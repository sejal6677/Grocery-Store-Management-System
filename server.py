import os
from dotenv import load_dotenv
load_dotenv()
import sys
import json
from functools import wraps
from flask import Flask, request, jsonify, session, redirect, send_from_directory, g

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_PATH = os.path.join(BASE_DIR, "backend")
sys.path.insert(0, BACKEND_PATH)

import pymysql
from flask import Flask, request, jsonify, session
from werkzeug.security import generate_password_hash, check_password_hash

from backend import sql_connect
import json
from backend import manage_functions


app = Flask(__name__)

# Set FLASK_SECRET_KEY in your environment before deployment.
# The fallback is only for local development.
app.secret_key = os.environ.get("FLASK_SECRET_KEY", "dev-only-change-this-secret")

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=False,  # Set True when using HTTPS in production.
)

# Get a separate database connection for each Flask request.
def get_db_connection():
    if "db_connection" not in g:
        g.db_connection = sql_connect.connect_sql()

    return g.db_connection


# Keep existing database function calls compatible.
class RequestConnection:
    def __getattr__(self, name):
        return getattr(get_db_connection(), name)


connection = RequestConnection()


# Close the request's database connection after the request finishes.
@app.teardown_appcontext
def close_db_connection(exception=None):
    db_connection = g.pop("db_connection", None)

    if db_connection is not None:
        db_connection.close()
        
# If your frontend runs on a different local origin (for example,
# VS Code Live Server at http://127.0.0.1:5500), set FRONTEND_ORIGIN
# to that exact origin. For same-origin hosting, this CORS configuration
# is not needed.
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://127.0.0.1:5500")


@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin")

    if origin == FRONTEND_ORIGIN:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Vary"] = "Origin"

    return response


def login_required(func):
    """Reject API requests that do not have an authenticated session."""
    @wraps(func)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({
                "success": False,
                "message": "Please login first."
            }), 401

        return func(*args, **kwargs)

    return wrapper

def admin_required(func):
    """Allow access only to authenticated admin users."""
    @wraps(func)
    def wrapper(*args, **kwargs):

        if "user_id" not in session:
            return jsonify({
                "success": False,
                "message": "Please login first."
            }), 401

        if session.get("role") != "admin":
            return jsonify({
                "success": False,
                "message": "Admin access required."
            }), 403

        return func(*args, **kwargs)

    return wrapper

def get_request_data():
    """Accept JSON payloads and regular form submissions."""
    return request.get_json(silent=True) or request.form


# -------------------- AUTHENTICATION APIs --------------------

@app.route("/api/register", methods=["POST"])
def register():
    data = get_request_data()

    full_name = str(data.get("full_name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")

    if not all([full_name, email, password]):
        return jsonify({
            "success": False,
            "message": "All required fields must be filled."
        }), 400

    if len(password) < 8:
        return jsonify({
            "success": False,
            "message": "Password must be at least 8 characters long."
        }), 400

    hashed_password = generate_password_hash(password)

    try:
        with connection.cursor() as cursor:

            # Existing logged-in Admin registering store employees
            if "user_id" in session:
                if session.get("role") != "admin":
                    return jsonify({
                        "success": False,
                        "message": "Admin access required."
                    }), 403

                role = str(data.get("role") or "").strip().lower()

                if role not in ["staff", "cashier"]:
                    return jsonify({
                        "success": False,
                        "message": "Please select Staff or Cashier."
                    }), 400

                cursor.execute(
                    """
                    INSERT INTO users
                    (full_name, email, role, password_hash, store_id)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        full_name,
                        email,
                        role,
                        hashed_password,
                        session["store_id"]
                    )
                )

                success_message = "Employee registered successfully."

            # Public registration: create a new store and its owner
            else:
                store_name = str(data.get("store_name") or "").strip()

                if not store_name:
                    return jsonify({
                        "success": False,
                        "message": "Store name is required."
                    }), 400

                cursor.execute(
                    "INSERT INTO stores (store_name) VALUES (%s)",
                    (store_name,)
                )
                store_id = cursor.lastrowid

                cursor.execute(
                    """
                    INSERT INTO users
                    (full_name, email, role, password_hash, store_id)
                    VALUES (%s, %s, 'admin', %s, %s)
                    """,
                    (full_name, email, hashed_password, store_id)
                )
                owner_id = cursor.lastrowid

                cursor.execute(
                    "UPDATE stores SET owner_user_id = %s WHERE store_id = %s",
                    (owner_id, store_id)
                )

                success_message = "Store registered successfully. You can now login."

        connection.commit()

        return jsonify({
            "success": True,
            "message": success_message
        }), 201

    except pymysql.err.IntegrityError:
        connection.rollback()
        return jsonify({
            "success": False,
            "message": "Email already exists."
        }), 409

    except Exception:
        connection.rollback()
        app.logger.exception("Registration failed")
        return jsonify({
            "success": False,
            "message": "Registration failed. Please try again."
        }), 500


@app.route("/api/login", methods=["POST"])
def login():
    data = get_request_data()

    email = str(data.get("email") or data.get("username") or "").strip().lower()
    password = str(data.get("password") or "")

    if not email or not password:
        return jsonify({
            "success": False,
            "message": "Enter email and password."
        }), 400

    try:
        with connection.cursor(pymysql.cursors.DictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, full_name, email, password_hash, role, store_id
                FROM users
                WHERE email = %s
                """,
                (email,)
            )
            user = cursor.fetchone()

        if not user or not check_password_hash(
            user["password_hash"], password
        ):
            return jsonify({
                "success": False,
                "message": "Invalid email or password."
            }), 401

        session.clear()
        session["user_id"] = user["id"]
        session["full_name"] = user["full_name"]
        session["email"] = user["email"]
        session["role"] = user["role"]
        session["store_id"] = user["store_id"]
        return jsonify({
            "success": True,
            "message": "Login successful.",
            "user": {
                "name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
                "store_id": user["store_id"]
            }
        }), 200

    except Exception:
        app.logger.exception("Login failed")
        return jsonify({
            "success": False,
            "message": "Login failed. Please try again."
        }), 500

@app.route("/api/change-password", methods=["POST"])
@login_required
def change_password():
    data = get_request_data()

    current_password = str(data.get("current_password") or "")
    new_password = str(data.get("new_password") or "")
    confirm_password = str(data.get("confirm_password") or "")

    if not all([current_password, new_password, confirm_password]):
        return jsonify({
            "success": False,
            "message": "All password fields are required."
        }), 400

    if len(new_password) < 8:
        return jsonify({
            "success": False,
            "message": "New password must be at least 8 characters long."
        }), 400

    if new_password != confirm_password:
        return jsonify({
            "success": False,
            "message": "New password and confirmation do not match."
        }), 400

    try:
        user_id = session["user_id"]

        with connection.cursor(pymysql.cursors.DictCursor) as cursor:
            cursor.execute(
                "SELECT password_hash FROM users WHERE id = %s",
                (user_id,)
            )
            user = cursor.fetchone()

            if not user or not check_password_hash(
                user["password_hash"], current_password
            ):
                return jsonify({
                    "success": False,
                    "message": "Current password is incorrect."
                }), 401

            if check_password_hash(user["password_hash"], new_password):
                return jsonify({
                    "success": False,
                    "message": "New password must be different from the current password."
                }), 400

            hashed_password = generate_password_hash(new_password)

            cursor.execute(
                """
                UPDATE users
                SET password_hash = %s
                WHERE id = %s
                """,
                (hashed_password, user_id)
            )

        connection.commit()

        return jsonify({
            "success": True,
            "message": "Password changed successfully."
        }), 200

    except Exception:
        connection.rollback()
        app.logger.exception("Password change failed")
        return jsonify({
            "success": False,
            "message": "Unable to change password. Please try again."
        }), 500

@app.route("/api/check-auth", methods=["GET"])
def check_auth():
    if "user_id" not in session:
        return jsonify({"authenticated": False}), 401

    return jsonify({
        "authenticated": True,
        "user": {
            "user_id": session["user_id"],
            "name": session["full_name"],
            "email": session["email"],
            "role": session["role"],
            "store_id": session["store_id"]
        }
    }), 200

@app.route("/api/users", methods=["GET"])
@admin_required
def get_users():
    try:
        with connection.cursor(pymysql.cursors.DictCursor) as cursor:
            cursor.execute("""
                SELECT id, full_name, email, role, created_at
                FROM users
                WHERE store_id = %s
                ORDER BY id ASC
            """, (session["store_id"],))

            users = cursor.fetchall()

        return jsonify({
            "success": True,
            "users": users
        }), 200

    except Exception:
        app.logger.exception("Fetching users failed")

        return jsonify({
            "success": False,
            "message": "Unable to fetch users."
        }), 500


@app.route("/api/users/<int:user_id>", methods=["PUT"])
@admin_required
def update_user(user_id):

    data = get_request_data()

    full_name = str(data.get("full_name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    role = str(data.get("role") or "").strip().lower()

    if not full_name or not email or not role:
        return jsonify({
            "success": False,
            "message": "All fields are required."
        }), 400

    if role not in ["staff", "cashier"]:
        return jsonify({
            "success": False,
            "message": "Only Staff and Cashier roles are allowed."
        }), 400

    try:
        with connection.cursor(pymysql.cursors.DictCursor) as cursor:

            cursor.execute(
                "SELECT id, role FROM users WHERE id = %s AND store_id = %s",
                (user_id, session["store_id"])
            )

            existing_user = cursor.fetchone()

            if not existing_user:
                return jsonify({
                    "success": False,
                    "message": "User not found."
                }), 404

            if existing_user["role"] == "admin":
                return jsonify({
                    "success": False,
                    "message": "Admin account cannot be edited here."
                }), 403

            cursor.execute(
                """
                UPDATE users
                SET full_name = %s, email = %s, role = %s
                WHERE id = %s AND store_id = %s
                """,
                (full_name, email, role, user_id, session["store_id"])
            )

        connection.commit()

        return jsonify({
            "success": True,
            "message": "User updated successfully."
        }), 200

    except pymysql.err.IntegrityError:
        connection.rollback()

        return jsonify({
            "success": False,
            "message": "Email address already exists."
        }), 409

    except Exception:
        connection.rollback()
        app.logger.exception("User update failed")

        return jsonify({
            "success": False,
            "message": "Unable to update user."
        }), 500


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()

    return jsonify({
        "success": True,
        "message": "Logged out successfully."
    }), 200


@app.route("/api/users/<int:user_id>", methods=["DELETE"])
@admin_required
def delete_user(user_id):

    # Prevent deleting the currently logged-in account
    if user_id == session.get("user_id"):
        return jsonify({
            "success": False,
            "message": "You cannot delete your own account."
        }), 403

    try:
        with connection.cursor(pymysql.cursors.DictCursor) as cursor:

            # Check whether the user exists
            cursor.execute(
                "SELECT id, role FROM users WHERE id = %s AND store_id = %s",
                (user_id, session["store_id"])
            )

            existing_user = cursor.fetchone()

            if not existing_user:
                return jsonify({
                    "success": False,
                    "message": "User not found."
                }), 404

            # Protect Admin accounts
            if existing_user["role"] == "admin":
                return jsonify({
                    "success": False,
                    "message": "Admin accounts cannot be deleted."
                }), 403

            # Check whether the user has existing orders
            cursor.execute(
                "SELECT COUNT(*) AS total FROM orders WHERE user_id = %s AND store_id = %s",
                (user_id, session["store_id"])
            )

            order_count = cursor.fetchone()["total"]

            if order_count > 0:
                return jsonify({
                    "success": False,
                    "message": "This user has existing orders and cannot be deleted."
                }), 409

            # Delete user only when safe
            cursor.execute(
                "DELETE FROM users WHERE id = %s AND store_id = %s",
                (user_id, session["store_id"])
            )

        connection.commit()

        return jsonify({
            "success": True,
            "message": "User deleted successfully."
        }), 200

    except Exception:
        connection.rollback()
        app.logger.exception("User deletion failed")

        return jsonify({
            "success": False,
            "message": "Unable to delete user."
        }), 500


# -------------------- GROCERY STORE APIs --------------------
# These routes now require a logged-in user.


UI_PATH = os.path.join(BASE_DIR, "ui")


@app.route("/", methods=["GET"])
def home_page():
    if "user_id" in session:
        return redirect("/dashboard")
    return redirect("/login")


@app.route("/login", methods=["GET"])
def login_page():
    if "user_id" in session:
        return redirect("/dashboard")
    return send_from_directory(UI_PATH, "login.html")


@app.route("/register", methods=["GET"])
def register_page():
    return send_from_directory(UI_PATH, "register.html")

@app.route("/inventory")
@login_required
def inventory_page():
    response = send_from_directory(UI_PATH, "inventory.html")
    return response

@app.route("/customers")
@login_required
def customers_page():
    return send_from_directory(UI_PATH, "customers.html")

@app.route("/dashboard", methods=["GET"])
def dashboard_page():
    if "user_id" not in session:
        return redirect("/login")
    return send_from_directory(UI_PATH, "index.html")

@app.route("/user-management", methods=["GET"])
def user_management_page():

    if "user_id" not in session:
        return redirect("/login")

    if session.get("role") != "admin":
        return redirect("/dashboard")

    return send_from_directory(UI_PATH, "user-management.html")


@app.route("/suppliers", methods=["GET"])
def suppliers_page():

    if "user_id" not in session:
        return redirect("/login")

    if session.get("role") != "admin":
        return redirect("/dashboard")

    return send_from_directory(UI_PATH, "suppliers.html")

@app.route("/purchase-orders", methods=["GET"])
def purchase_orders_page():

    if "user_id" not in session:
        return redirect("/login")

    if session.get("role") != "admin":
        return redirect("/dashboard")

    return send_from_directory(UI_PATH, "purchase-orders.html")


@app.route("/index.html")
def index_page():
    return redirect("/dashboard")


@app.route("/manage-product.html")
def manage_product_page():
    if "user_id" not in session:
        return redirect("/login")
    return send_from_directory(UI_PATH, "manage-product.html")


@app.route("/order.html")
def order_page():
    if "user_id" not in session:
        return redirect("/login")
    return send_from_directory(UI_PATH, "order.html")


@app.route("/order_details.html")
def order_details_page():
    if "user_id" not in session:
        return redirect("/login")
    return send_from_directory(UI_PATH, "order_details.html")
@app.route("/order-history")
def order_history_page():
    if "user_id" not in session:
        return redirect("/login")
    return send_from_directory(UI_PATH, "order-history.html")


@app.route("/change-password")
@login_required
def change_password_page():
    return send_from_directory(UI_PATH, "change-password.html")


@app.route("/reports")
@login_required
def reports_page():
    return send_from_directory(UI_PATH, "reports.html")


@app.route("/receipt/<int:order_id>")
@login_required
def receipt_page(order_id):
    return send_from_directory(UI_PATH, "receipt.html")


@app.route("/css/<path:filename>")
def serve_css(filename):
    return send_from_directory(os.path.join(UI_PATH, "css"), filename)


@app.route("/js/<path:filename>")
def serve_js(filename):
    return send_from_directory(os.path.join(UI_PATH, "js"), filename)

@app.route("/images/<path:filename>")
def serve_images(filename):
    return send_from_directory(os.path.join(UI_PATH, "images"), filename)

@app.route("/getProducts", methods=["GET"])
@login_required
def get_products():
    response = manage_functions.get_all_products(connection, session['store_id'])
    return jsonify(response)


@app.route("/insertProduct", methods=["POST"])
@login_required
def insert_product():
    request_payload = json.loads(request.form["data"])
    product_id = manage_functions.insert_new_product(connection, request_payload, session['store_id'])

    return jsonify({
        "product_id": product_id
    })


@app.route("/updateProduct", methods=["POST"])
@login_required
def update_product():
    request_payload = json.loads(request.form["data"])
    product_id = manage_functions.update_a_product(connection, request_payload, session['store_id'])

    return jsonify({
        "product_id": product_id
    })


@app.route("/deleteProduct", methods=["POST"])
@login_required
def delete_product():
    return_id = manage_functions.delete_product(
        connection,
        request.form["product_id"],
        session['store_id']
    )

    return jsonify({
        "product_id": return_id
    })



@app.route("/getAllOrders", methods=["GET", "POST"])
@login_required
def get_all_orders():
    store_id = session["store_id"]

    response = manage_functions.get_all_orders(
        connection,
        store_id,
        include_details=False
    )

    return jsonify(response)


@app.route("/insertOrder", methods=["POST"])
@login_required
def insert_order():
    try:
        request_payload = json.loads(request.form["data"])

        user_id = session["user_id"]

        order_id = manage_functions.insert_order(
            connection,
            request_payload,
            user_id,
            session["store_id"]
        )

        return jsonify({
            "order_id": order_id,
            "message": "Order saved successfully."
        }), 200

    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    except Exception as e:
        connection.rollback()
        print("Order save error:", e)

        return jsonify({
            "error": "Unable to save order. Please try again."
        }), 500


@app.route("/orderDetails", methods=["GET", "POST"])
@login_required
def order_details():
    user_id = session["user_id"]

    response = manage_functions.get_all_order_details(
        connection,
        user_id
    )

    return jsonify(response)




@app.route("/api/orders/<int:order_id>/status", methods=["POST"])
@login_required
def update_order_status_api(order_id):
    data = get_request_data()
    status = str(data.get("status") or "").strip()

    if status not in ["Pending", "Completed", "Cancelled"]:
        return jsonify({
            "success": False,
            "message": "Please select a valid order status."
        }), 400

    try:
        updated = manage_functions.update_order_status(
            connection,
            order_id,
            session["store_id"],
            status
        )

        if not updated:
            return jsonify({
                "success": False,
                "message": "Order not found."
            }), 404

        return jsonify({
            "success": True,
            "message": "Order status updated successfully.",
            "order_status": status
        })

    except Exception:
        app.logger.exception("Failed to update order status")
        return jsonify({
            "success": False,
            "message": "Unable to update order status."
        }), 500
@app.route("/api/reports/sales", methods=["GET"])
@login_required
def sales_report_api():
    try:
        store_id = session["store_id"]

        report = manage_functions.get_sales_report(
            connection,
            store_id
        )

        return jsonify({
            "success": True,
            "report": report
        })

    except Exception:
        app.logger.exception("Failed to generate sales report")
        return jsonify({
            "success": False,
            "message": "Unable to generate sales report."
        }), 500


@app.route("/api/receipt/<int:order_id>", methods=["GET"])
@login_required
def get_order_receipt_api(order_id):
    try:
        store_id = session["store_id"]

        receipt = manage_functions.get_order_receipt(
            connection,
            order_id,
            store_id
        )

        if receipt is None:
            return jsonify({
                "success": False,
                "message": "Receipt not found."
            }), 404

        return jsonify({
            "success": True,
            "receipt": receipt
        })

    except Exception:
        app.logger.exception("Failed to fetch receipt")
        return jsonify({
            "success": False,
            "message": "Unable to load receipt."
        }), 500


@app.route("/getUOM", methods=["GET"])
@login_required
def get_uom():
    response = manage_functions.get_uoms(connection)
    return jsonify(response)

@app.route("/api/inventory", methods=["GET"])
@login_required
def get_inventory():
    try:
        response = manage_functions.get_all_inventory(
            connection,
            session["store_id"]
        )
        return jsonify({
            "success": True,
            "inventory": response
        })

    except Exception:
        app.logger.exception("Failed to fetch inventory")
        return jsonify({
            "success": False,
            "message": "Unable to fetch inventory."
        }), 500

@app.route("/api/inventory/update-stock", methods=["POST"])
@login_required
def update_inventory_stock():
    from decimal import Decimal, InvalidOperation

    data = request.get_json(silent=True) or {}

    try:
        product_id = int(data.get("product_id"))
        action = str(data.get("action", "")).strip().lower()
        quantity = Decimal(str(data.get("quantity", "")))

        if product_id <= 0:
            raise ValueError("Invalid product.")

        if action not in ["add", "reduce"]:
            raise ValueError("Invalid stock action.")

        if not quantity.is_finite() or quantity <= 0:
            raise ValueError("Quantity must be greater than zero.")

        new_stock = manage_functions.update_inventory_stock(
            connection,
            product_id,
            action,
            quantity
        )

        return jsonify({
            "success": True,
            "message": "Stock updated successfully.",
            "current_stock": new_stock
        })

    except (ValueError, InvalidOperation, TypeError):
        return jsonify({
            "success": False,
            "message": "Please provide a valid product and quantity."
        }), 400

    except Exception as error:
        if "Insufficient stock" in str(error):
            return jsonify({
                "success": False,
                "message": str(error)
            }), 400

        app.logger.exception("Stock update failed")
        return jsonify({
            "success": False,
            "message": "Unable to update stock."
        }), 500

@app.route("/api/inventory/update-minimum-stock", methods=["POST"])
@login_required
def update_minimum_stock():
    from decimal import Decimal, InvalidOperation

    data = request.get_json(silent=True) or {}

    try:
        product_id = int(data.get("product_id"))
        minimum_stock = Decimal(str(data.get("minimum_stock", "")))

        if product_id <= 0:
            raise ValueError("Invalid product.")

        if not minimum_stock.is_finite() or minimum_stock < 0:
            raise ValueError("Minimum stock cannot be negative.")

        manage_functions.update_minimum_stock(
            connection,
            product_id,
            minimum_stock
        )

        return jsonify({
            "success": True,
            "message": "Minimum stock updated successfully."
        })

    except (ValueError, InvalidOperation, TypeError):
        return jsonify({
            "success": False,
            "message": "Please enter a valid minimum stock value."
        }), 400

    except Exception:
        app.logger.exception("Minimum stock update failed")
        return jsonify({
            "success": False,
            "message": "Unable to update minimum stock."
        }), 500


# -------------------- CUSTOMER APIs --------------------

@app.route("/api/customers", methods=["GET"])
@login_required
def get_customers():
    try:
        customers = manage_functions.get_all_customers(connection)

        return jsonify({
            "success": True,
            "customers": customers
        })

    except Exception:
        app.logger.exception("Failed to fetch customers")
        return jsonify({
            "success": False,
            "message": "Unable to fetch customers."
        }), 500


@app.route("/api/customers", methods=["POST"])
@login_required
def add_customer():
    data = get_request_data()

    try:
        customer_name = str(data.get("customer_name", "")).strip()
        phone = str(data.get("phone", "")).strip()
        email = str(data.get("email", "")).strip() or None
        address = str(data.get("address", "")).strip() or None

        if not customer_name or not phone:
            return jsonify({
                "success": False,
                "message": "Customer name and phone are required."
            }), 400

        customer_id = manage_functions.insert_customer(
            connection,
            {
                "customer_name": customer_name,
                "phone": phone,
                "email": email,
                "address": address
            },
            session["store_id"]
        )

        return jsonify({
            "success": True,
            "message": "Customer added successfully.",
            "customer_id": customer_id
        }), 201

    except Exception:
        app.logger.exception("Failed to add customer")
        return jsonify({
            "success": False,
            "message": "Unable to add customer."
        }), 500


@app.route("/api/customers/<int:customer_id>", methods=["PUT"])
@login_required
def edit_customer(customer_id):
    data = get_request_data()

    try:
        customer_name = str(data.get("customer_name", "")).strip()
        phone = str(data.get("phone", "")).strip()
        email = str(data.get("email", "")).strip() or None
        address = str(data.get("address", "")).strip() or None

        if not customer_name or not phone:
            return jsonify({
                "success": False,
                "message": "Customer name and phone are required."
            }), 400

        manage_functions.update_customer(
            connection,
            {
                "customer_id": customer_id,
                "customer_name": customer_name,
                "phone": phone,
                "email": email,
                "address": address
            }
        )

        return jsonify({
            "success": True,
            "message": "Customer updated successfully."
        })

    except Exception:
        app.logger.exception("Failed to update customer")
        return jsonify({
            "success": False,
            "message": "Unable to update customer."
        }), 500


@app.route("/api/customers/<int:customer_id>", methods=["DELETE"])
@login_required
def remove_customer(customer_id):
    try:
        deleted = manage_functions.delete_customer(
            connection,
            customer_id
        )

        if not deleted:
            return jsonify({
                "success": False,
                "message": "Customer not found."
            }), 404

        return jsonify({
            "success": True,
            "message": "Customer deleted successfully."
        })

    except Exception:
        app.logger.exception("Failed to delete customer")
        return jsonify({
            "success": False,
            "message": "Unable to delete customer."
        }), 500





# -------------------- SUPPLIER APIs --------------------

@app.route("/api/suppliers", methods=["GET"])
@admin_required
def get_suppliers():
    try:
        suppliers = manage_functions.get_all_suppliers(connection)

        return jsonify({
            "success": True,
            "suppliers": suppliers
        })

    except Exception:
        app.logger.exception("Failed to fetch suppliers")
        return jsonify({
            "success": False,
            "message": "Unable to fetch suppliers."
        }), 500


@app.route("/api/suppliers", methods=["POST"])
@admin_required
def add_supplier():
    data = get_request_data()

    try:
        supplier_name = str(data.get("supplier_name") or "").strip()

        if not supplier_name:
            return jsonify({
                "success": False,
                "message": "Supplier name is required."
            }), 400

        supplier_id = manage_functions.insert_supplier(
            connection,
            {
                "supplier_name": supplier_name,
                "contact_person": str(data.get("contact_person") or "").strip() or None,
                "phone": str(data.get("phone") or "").strip() or None,
                "email": str(data.get("email") or "").strip() or None,
                "address": str(data.get("address") or "").strip() or None,
                "notes": str(data.get("notes") or "").strip() or None
            }
        )

        return jsonify({
            "success": True,
            "message": "Supplier added successfully.",
            "supplier_id": supplier_id
        }), 201

    except Exception:
        app.logger.exception("Failed to add supplier")
        return jsonify({
            "success": False,
            "message": "Unable to add supplier."
        }), 500


@app.route("/api/suppliers/<int:supplier_id>", methods=["PUT"])
@admin_required
def edit_supplier(supplier_id):
    data = get_request_data()

    try:
        supplier_name = str(data.get("supplier_name") or "").strip()

        if not supplier_name:
            return jsonify({
                "success": False,
                "message": "Supplier name is required."
            }), 400

        existing_suppliers = manage_functions.get_all_suppliers(connection)

        if not any(s["supplier_id"] == supplier_id for s in existing_suppliers):
            return jsonify({
                "success": False,
                "message": "Supplier not found."
            }), 404

        manage_functions.update_supplier(
            connection,
            {
                "supplier_id": supplier_id,
                "supplier_name": supplier_name,
                "contact_person": str(data.get("contact_person") or "").strip() or None,
                "phone": str(data.get("phone") or "").strip() or None,
                "email": str(data.get("email") or "").strip() or None,
                "address": str(data.get("address") or "").strip() or None,
                "notes": str(data.get("notes") or "").strip() or None
            }
        )

        return jsonify({
            "success": True,
            "message": "Supplier updated successfully."
        })

    except Exception:
        app.logger.exception("Failed to update supplier")
        return jsonify({
            "success": False,
            "message": "Unable to update supplier."
        }), 500


@app.route("/api/suppliers/<int:supplier_id>", methods=["DELETE"])
@admin_required
def remove_supplier(supplier_id):
    try:
        deleted = manage_functions.delete_supplier(
            connection,
            supplier_id
        )

        if not deleted:
            return jsonify({
                "success": False,
                "message": "Supplier not found."
            }), 404

        return jsonify({
            "success": True,
            "message": "Supplier deleted successfully."
        })

    except ValueError as error:
        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception:
        app.logger.exception("Failed to delete supplier")
        return jsonify({
            "success": False,
            "message": "Unable to delete supplier."
        }), 500


@app.route("/sidebar.html")
@login_required
def sidebar_page():
    return send_from_directory(UI_PATH, "sidebar.html")













# -------------------- PURCHASE ORDER APIs --------------------

@app.route("/api/purchase-orders", methods=["GET"])
@admin_required
def get_purchase_orders():
    try:
        orders = manage_functions.get_all_purchase_orders(connection)

        return jsonify({
            "success": True,
            "purchase_orders": orders
        })

    except Exception:
        app.logger.exception("Failed to fetch purchase orders")
        return jsonify({
            "success": False,
            "message": "Unable to fetch purchase orders."
        }), 500


@app.route("/api/purchase-orders", methods=["POST"])
@admin_required
def add_purchase_order():
    data = get_request_data()

    try:
        supplier_id = int(data.get("supplier_id"))
        items = data.get("items")

        if supplier_id <= 0:
            return jsonify({
                "success": False,
                "message": "Please select a valid supplier."
            }), 400

        if not isinstance(items, list) or not items:
            return jsonify({
                "success": False,
                "message": "Please add at least one product."
            }), 400

        result = manage_functions.create_purchase_order(
            connection,
            supplier_id,
            items,
            session["user_id"]
        )

        return jsonify({
            "success": True,
            "message": "Purchase order created successfully.",
            "purchase_order": result
        }), 201

    except (ValueError, TypeError) as error:
        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception:
        app.logger.exception("Failed to create purchase order")
        return jsonify({
            "success": False,
            "message": "Unable to create purchase order."
        }), 500


@app.route("/api/purchase-orders/<int:item_id>/receive", methods=["POST"])
@admin_required
def receive_purchase_order(item_id):
    data = get_request_data()

    try:
        quantity = data.get("quantity")

        if quantity is None:
            return jsonify({
                "success": False,
                "message": "Received quantity is required."
            }), 400

        result = manage_functions.receive_purchase_order_item(
            connection,
            item_id,
            quantity,
            session["user_id"]
        )

        return jsonify({
            "success": True,
            "message": "Stock received successfully.",
            "receipt": result
        })

    except (ValueError, TypeError) as error:
        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception:
        app.logger.exception("Failed to receive purchase order items")
        return jsonify({
            "success": False,
            "message": "Unable to receive stock."
        }), 500

if __name__ == "__main__":
    print("Starting Python Flask Server For Grocery Store Management System")
    app.run(port=5000, debug=True)

