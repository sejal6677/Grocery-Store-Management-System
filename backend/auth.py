from flask import Blueprint, request, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps
import pymysql
from sql_connect import connect_sql

auth = Blueprint("auth", __name__)


def login_required(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({
                "success": False,
                "message": "Please login first"
            }), 401

        return func(*args, **kwargs)

    return wrapper


# USER REGISTRATION
@auth.route("/api/register", methods=["POST"])
def register():

    data = request.get_json()

    full_name = data.get("full_name", "").strip()
    username = data.get("username", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not all([full_name, username, email, password]):
        return jsonify({
            "success": False,
            "message": "All fields are required"
        }), 400

    if len(password) < 8:
        return jsonify({
            "success": False,
            "message": "Password must contain at least 8 characters"
        }), 400

    hashed_password = generate_password_hash(password)

    cnx = connect_sql()

    try:
        with cnx.cursor() as cursor:

            cursor.execute("""
                INSERT INTO users
                (full_name, username, email, password)
                VALUES (%s, %s, %s, %s)
            """, (full_name, username, email, hashed_password))

        cnx.commit()

        return jsonify({
            "success": True,
            "message": "Registration successful. Please login."
        }), 201

    except pymysql.err.IntegrityError:
        cnx.rollback()

        return jsonify({
            "success": False,
            "message": "Username or email already exists"
        }), 409

    finally:
        cnx.close()


# USER LOGIN
@auth.route("/api/login", methods=["POST"])
def login():

    data = request.get_json()

    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return jsonify({
            "success": False,
            "message": "Enter username and password"
        }), 400

    cnx = connect_sql()

    try:
        with cnx.cursor(pymysql.cursors.DictCursor) as cursor:

            cursor.execute("""
                SELECT user_id, full_name, username,
                       email, password
                FROM users
                WHERE username = %s OR email = %s
            """, (username, username.lower()))

            user = cursor.fetchone()

        if user and check_password_hash(user["password"], password):
            session["user_id"] = user["user_id"]
            session["full_name"] = user["full_name"]
            session["email"] = user["email"]

        return jsonify({
                "success": True,
                "message": "Login successful",
                "user": {
                    "name": user["full_name"],
                    "username": user["username"]
                }
            })

        return jsonify({
            "success": False,
            "message": "Invalid username or password"
        }), 401

    finally:
        cnx.close()


# CHECK LOGIN STATUS
@auth.route("/api/check-auth", methods=["GET"])
def check_auth():
    if "user_id" not in session:
        return jsonify({"authenticated": False}), 401

    return jsonify({
        "authenticated": True,
        "user": {
            "user_id": session["user_id"],
            "name": session["full_name"],
            "email": session["email"]
        }
    }), 200


# USER LOGOUT
@auth.route("/api/logout", methods=["POST"])
def logout():

    session.clear()

    return jsonify({
        "success": True,
        "message": "Logged out successfully"
    })