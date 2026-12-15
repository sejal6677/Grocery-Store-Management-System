from urllib import response

from sql_connect import connect_sql
from datetime import datetime

#product function 

def get_all_products(connection, store_id):
    cursor = connection.cursor()
    query = ("select products.product_id, products.name, products.uom_id, products.price_per_unit, uom.uom_name from products inner join uom on products.uom_id=uom.uom_id WHERE products.store_id = %s")
    cursor.execute(query, (store_id,))
    response = []
    for (product_id, name, uom_id, price_per_unit, uom_name) in cursor:
        response.append({
            'product_id': product_id,
            'name': name,
            'uom_id': uom_id,
            'price_per_unit': price_per_unit,
            'uom_name': uom_name
        })
    return response

def insert_new_product(connection, product, store_id):
    cursor = connection.cursor()
    query = ("INSERT INTO products "
             "(name, uom_id, price_per_unit, store_id)"
             "VALUES (%s, %s, %s, %s)")
    data = (product['product_name'], product['uom_id'], product['price_per_unit'], store_id)
    cursor.execute(query, data)
    connection.commit()
    return cursor.lastrowid

def delete_product(connection, product_id, store_id):
    cursor = connection.cursor()
    query = "DELETE FROM products WHERE product_id = %s AND store_id = %s"
    cursor.execute(query, (product_id, store_id))
    connection.commit()
    return cursor.lastrowid

def update_a_product(connection, product, store_id):
    cursor = connection.cursor()
    product_id = product['product_id']
    query = ("update products set name = %s, uom_id = %s, price_per_unit = %s where product_id = %s AND store_id = %s;")
    data = (product['product_name'] , product['uom_id'], product['price_per_unit'], product_id, store_id)
    cursor.execute(query,data)
    connection.commit()
    return product_id


#order functions 

def insert_order(connection, order, user_id, store_id):
    from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

    cursor = connection.cursor()

    try:
        connection.begin()

        customer_id = order.get("customer_id")

        if not customer_id:
            raise ValueError("Please select a customer.")

        if not order.get("order_details"):
            raise ValueError("Please add at least one product.")

        # Validate customer
        cursor.execute(
            """
            SELECT customer_name
            FROM customers
            WHERE customer_id = %s AND store_id = %s
            """,
            (customer_id, store_id)
        )

        customer = cursor.fetchone()

        if customer is None:
            raise ValueError("Selected customer does not exist.")

        customer_name = customer[0]

        # Validate quantities and combine duplicate products
        product_quantities = {}

        for item in order["order_details"]:
            product_id = int(item["product_id"])
            quantity = Decimal(str(item["quantity"]))

            if not quantity.is_finite() or quantity <= 0:
                raise ValueError("Product quantity must be greater than zero.")

            product_quantities[product_id] = (
                product_quantities.get(product_id, Decimal("0"))
                + quantity
            )

        # Lock inventory and validate available stock
        stock_updates = {}

        for product_id in sorted(product_quantities):
            cursor.execute(
                """
                SELECT p.price_per_unit, i.current_stock
                FROM products p
                JOIN inventory i ON p.product_id = i.product_id
                WHERE p.product_id = %s AND p.store_id = %s
                FOR UPDATE
                """,
                (product_id, store_id)
            )

            record = cursor.fetchone()

            if record is None:
                raise ValueError(
                    f"Product ID {product_id} or its inventory record was not found."
                )

            price = Decimal(str(record[0]))
            available_stock = Decimal(str(record[1]))
            requested_quantity = product_quantities[product_id]

            if not price.is_finite() or price < 0:
                raise ValueError("Invalid product price.")

            if requested_quantity > available_stock:
                raise ValueError(
                    f"Insufficient stock for product ID {product_id}. "
                    f"Available: {available_stock}, "
                    f"Requested: {requested_quantity}"
                )

            stock_updates[product_id] = (
                available_stock - requested_quantity
            )

        # Calculate totals using database prices
        order_details_data = []
        grand_total = Decimal("0.00")

        for item in order["order_details"]:
            product_id = int(item["product_id"])
            quantity = Decimal(str(item["quantity"]))

            cursor.execute(
                """
                SELECT price_per_unit
                FROM products
                WHERE product_id = %s AND store_id = %s
                """,
                (product_id, store_id)
            )

            product = cursor.fetchone()

            if product is None:
                raise ValueError("Selected product does not exist.")

            price = Decimal(str(product[0]))

            line_total = (price * quantity).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            grand_total += line_total

            order_details_data.append((
                product_id,
                float(quantity),
                float(line_total)
            ))

        grand_total = grand_total.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

        # Validate payment method
        payment_method = order.get("payment_method", "Cash")

        if payment_method not in ("Cash", "UPI", "Card"):
            raise ValueError("Invalid payment method.")

        # Generate transaction reference
        transaction_id = "TXN-" + datetime.now().strftime("%Y%m%d%H%M%S")

        # Insert order
        cursor.execute(
            """
            INSERT INTO orders
            (customer_name, customer_id, total, datetime, user_id,
             payment_method, transaction_id, order_status, store_id)
            VALUES (%s, %s, %s, %s, %s, %s, %s, 'Pending', %s)
            """,
            (
                customer_name,
                int(customer_id),
                float(grand_total),
                datetime.now(),
                user_id,
                payment_method,
                transaction_id,
                store_id
            )
        )

        order_id = cursor.lastrowid

        # Insert order details
        cursor.executemany(
            """
            INSERT INTO order_details
            (order_id, product_id, quantity, total_price)
            VALUES (%s, %s, %s, %s)
            """,
            [
                (
                    order_id,
                    product_id,
                    quantity,
                    total_price
                )
                for product_id, quantity, total_price in order_details_data
            ]
        )

        # Deduct stock
        for product_id, new_stock in stock_updates.items():
            cursor.execute(
                """
                UPDATE inventory
                SET current_stock = %s
                WHERE product_id = %s AND store_id = %s
                """,
                (new_stock, product_id, store_id)
            )

        connection.commit()

        return order_id

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()


def get_all_order_details(connection, user_id):
    cursor = connection.cursor()

    query = (
        "SELECT order_details.order_id, order_details.quantity, "
        "order_details.total_price, products.name, "
        "products.price_per_unit, orders.order_status "
        "FROM order_details "
        "LEFT JOIN products ON order_details.product_id = products.product_id "
        "INNER JOIN orders ON order_details.order_id = orders.order_id "
        "WHERE orders.user_id = %s"
    )

    cursor.execute(query, (user_id,))

    records = []

    for (order_id, quantity, total_price, product_name, price_per_unit, order_status) in cursor:
        records.append({
            'order_id': order_id,
            'quantity': quantity,
            'total_price': total_price,
            'product_name': product_name,
            'price_per_unit': price_per_unit,
            'order_status': order_status
        })

    cursor.close()
    return records


def get_order_details(connection, order_id, store_id):
    cursor = connection.cursor()

    query = (
        "SELECT order_details.order_id, order_details.quantity, "
        "order_details.total_price, products.name, "
        "products.price_per_unit, orders.order_status "
        "FROM order_details "
        "LEFT JOIN products ON order_details.product_id = products.product_id "
        "INNER JOIN orders ON order_details.order_id = orders.order_id "
        "WHERE order_details.order_id = %s AND orders.store_id = %s"
    )

    cursor.execute(query, (order_id, store_id))

    records = []

    for (order_id, quantity, total_price, product_name, price_per_unit, order_status) in cursor:
        records.append({
            'order_id': order_id,
            'quantity': quantity,
            'total_price': total_price,
            'product_name': product_name,
            'price_per_unit': price_per_unit,
            'order_status': order_status
        })

    cursor.close()
    return records


def get_order_receipt(connection, order_id, store_id):
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT order_id, customer_name, total, datetime,
                   payment_method, transaction_id
            FROM orders
            WHERE order_id = %s AND store_id = %s
            """,
            (order_id, store_id)
        )

        order = cursor.fetchone()

        if order is None:
            return None

        receipt = {
            "order_id": order[0],
            "customer_name": order[1],
            "total": order[2],
            "datetime": order[3],
            "payment_method": order[4],
            "transaction_id": order[5],
            "order_details": get_order_details(
                connection,
                order_id,
                store_id
            )
        }

        return receipt

    finally:
        cursor.close()

def get_all_orders(connection, store_id, include_details=True):
    cursor = connection.cursor()

    query = (
        "SELECT order_id, customer_name, total, datetime, order_status "
        "FROM orders WHERE store_id = %s "
        "ORDER BY datetime DESC"
    )

    cursor.execute(query, (store_id,))

    response = []

    for (order_id, customer_name, total, dt, order_status) in cursor:
        response.append({
            'order_id': order_id,
            'customer_name': customer_name,
            'total': total,
            'datetime': dt,
            'order_status': order_status,
        })

    cursor.close()

    if include_details:
        for record in response:
            record['order_details'] = get_order_details(
                connection,
                record['order_id'],
                store_id
            )

    return response


def update_order_status(connection, order_id, store_id, status):
    allowed_statuses = ["Pending", "Completed", "Cancelled"]

    if status not in allowed_statuses:
        raise ValueError("Invalid order status.")

    cursor = connection.cursor()

    try:
        cursor.execute(
            "SELECT order_id FROM orders WHERE order_id = %s AND store_id = %s",
            (order_id, store_id)
        )

        if not cursor.fetchone():
            return False

        cursor.execute(
            "UPDATE orders SET order_status = %s "
            "WHERE order_id = %s AND store_id = %s",
            (status, order_id, store_id)
        )

        connection.commit()
        return True

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()


#Units of measurement function

def get_uoms(connection):
    cursor = connection.cursor()
    query = ("select * from uom")
    cursor.execute(query)
    response = []
    for (uom_id, uom_name) in cursor:
        response.append({
            'uom_id': uom_id,
            'uom_name': uom_name
        })
    return response

# Inventory functions

def get_all_inventory(connection, store_id):
    cursor = connection.cursor()

    query = """
        SELECT
            products.product_id,
            products.name,
            uom.uom_name,
            inventory.current_stock,
            inventory.minimum_stock,
            inventory.updated_at
        FROM products
        INNER JOIN uom
            ON products.uom_id = uom.uom_id
        LEFT JOIN inventory
            ON products.product_id = inventory.product_id
        WHERE products.store_id = %s
        ORDER BY products.product_id
    """

    cursor.execute(query, (store_id,))

    response = []

    for (product_id, name, uom_name, current_stock,
         minimum_stock, updated_at) in cursor:

        current_stock = float(current_stock or 0)
        minimum_stock = float(minimum_stock or 0)

        if current_stock <= 0:
            status = "Out of Stock"
        elif current_stock <= minimum_stock:
            status = "Low Stock"
        else:
            status = "In Stock"

        response.append({
            "product_id": product_id,
            "name": name,
            "uom_name": uom_name,
            "current_stock": current_stock,
            "minimum_stock": minimum_stock,
            "status": status,
            "updated_at": updated_at.strftime("%Y-%m-%d %H:%M:%S")
                if updated_at else None
        })

    cursor.close()
    return response

def update_inventory_stock(connection, product_id, action, quantity):
    from decimal import Decimal

    cursor = connection.cursor()

    try:
        connection.begin()

        # Create an inventory record if it does not exist
        cursor.execute(
            """
            INSERT IGNORE INTO inventory (product_id)
            VALUES (%s)
            """,
            (product_id,)
        )

        # Lock the inventory row during the update
        cursor.execute(
            """
            SELECT current_stock
            FROM inventory
            WHERE product_id = %s
            FOR UPDATE
            """,
            (product_id,)
        )

        record = cursor.fetchone()

        if record is None:
            raise ValueError("Inventory record not found.")

        current_stock = Decimal(str(record[0]))
        quantity = Decimal(str(quantity))

        if action == "add":
            new_stock = current_stock + quantity

        elif action == "reduce":
            if quantity > current_stock:
                raise ValueError(
                    "Insufficient stock. Available stock: "
                    + str(current_stock)
                )

            new_stock = current_stock - quantity

        else:
            raise ValueError("Invalid stock action.")

        cursor.execute(
            """
            UPDATE inventory
            SET current_stock = %s
            WHERE product_id = %s
            """,
            (new_stock, product_id)
        )

        connection.commit()

        return float(new_stock)

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()

def update_minimum_stock(connection, product_id, minimum_stock):
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            UPDATE inventory
            SET minimum_stock = %s
            WHERE product_id = %s
            """,
            (minimum_stock, product_id)
        )

        if cursor.rowcount == 0:
            cursor.execute(
                """
                SELECT product_id
                FROM inventory
                WHERE product_id = %s
                """,
                (product_id,)
            )

            if cursor.fetchone() is None:
                raise ValueError("Inventory record not found.")

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()

# customer functions

def get_all_customers(connection):
    cursor = connection.cursor()

    query = """
        SELECT customer_id, customer_name, phone, email, address, created_at
        FROM customers
        ORDER BY customer_id DESC
    """

    cursor.execute(query)

    response = []

    for (customer_id, customer_name, phone, email, address, created_at) in cursor:
        response.append({
            'customer_id': customer_id,
            'customer_name': customer_name,
            'phone': phone,
            'email': email,
            'address': address,
            'created_at': created_at
        })

    cursor.close()
    return response


def insert_customer(connection, customer, store_id):
    cursor = connection.cursor()

    query = """
        INSERT INTO customers
        (customer_name, phone, email, address, store_id)
        VALUES (%s, %s, %s, %s, %s)
    """

    data = (
        customer['customer_name'],
        customer['phone'],
        customer.get('email'),
        customer.get('address'),
        store_id
    )

    cursor.execute(query, data)
    connection.commit()

    customer_id = cursor.lastrowid
    cursor.close()

    return customer_id

def update_customer(connection, customer):
    cursor = connection.cursor()

    query = """
        UPDATE customers
        SET customer_name = %s,
            phone = %s,
            email = %s,
            address = %s
        WHERE customer_id = %s
    """

    data = (
        customer['customer_name'],
        customer['phone'],
        customer.get('email'),
        customer.get('address'),
        customer['customer_id']
    )

    cursor.execute(query, data)
    connection.commit()

    cursor.close()
    return customer['customer_id']


def delete_customer(connection, customer_id):
    cursor = connection.cursor()

    query = "DELETE FROM customers WHERE customer_id = %s"

    cursor.execute(query, (customer_id,))
    connection.commit()

    deleted = cursor.rowcount > 0
    cursor.close()

    return deleted

# sales report functions

def get_sales_report(connection, store_id):
    cursor = connection.cursor()

    try:
        # Overall sales summary
        cursor.execute("""
            SELECT
                COUNT(order_id),
                COALESCE(SUM(total), 0),
                COALESCE(AVG(total), 0)
            FROM orders
            WHERE store_id = %s
        """, (store_id,))

        total_orders, total_sales, average_order_value = cursor.fetchone()

                # Count orders by status for the current store
        cursor.execute("""
            SELECT
                COALESCE(SUM(CASE WHEN order_status = 'Completed' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN order_status = 'Cancelled' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN order_status = 'Pending' THEN 1 ELSE 0 END), 0)
            FROM orders
            WHERE store_id = %s
        """, (store_id,))

        completed_orders, cancelled_orders, pending_orders = cursor.fetchone()

        # Daily sales for the last 7 days
        cursor.execute("""
            SELECT
                DATE(datetime),
                COUNT(order_id),
                COALESCE(SUM(total), 0)
            FROM orders
            WHERE store_id = %s
              AND datetime >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
            GROUP BY DATE(datetime)
            ORDER BY DATE(datetime)
        """, (store_id,))

        daily_sales_rows = {
            str(row[0]): {
                "date": str(row[0]),
                "orders": int(row[1] or 0),
                "sales": float(row[2] or 0)
            }
            for row in cursor.fetchall()
        }

        # Include all seven dates, even when there were no orders.
        from datetime import date, timedelta

        today = date.today()
        daily_sales = []

        for day_offset in range(6, -1, -1):
            current_date = today - timedelta(days=day_offset)
            date_key = str(current_date)

            daily_sales.append(
                daily_sales_rows.get(date_key, {
                    "date": date_key,
                    "orders": 0,
                    "sales": 0.0
                })
            )

        # Monthly sales for the last 12 months
        cursor.execute("""
            SELECT
                DATE_FORMAT(datetime, '%%Y-%%m'),
                COUNT(order_id),
                COALESCE(SUM(total), 0)
            FROM orders
            WHERE store_id = %s
              AND datetime >= DATE_SUB(
                  DATE_FORMAT(CURDATE(), '%%Y-%%m-01'),
                  INTERVAL 11 MONTH
              )
            GROUP BY DATE_FORMAT(datetime, '%%Y-%%m')
            ORDER BY DATE_FORMAT(datetime, '%%Y-%%m')
        """, (store_id,))

        monthly_sales = [
            {
                "month": row[0],
                "orders": row[1],
                "sales": float(row[2])
            }
            for row in cursor.fetchall()
        ]

        # Yearly sales for the current year and previous 4 years
        cursor.execute("""
            SELECT
                YEAR(datetime),
                COUNT(order_id),
                COALESCE(SUM(total), 0)
            FROM orders
            WHERE store_id = %s
              AND YEAR(datetime) >= YEAR(CURDATE()) - 4
            GROUP BY YEAR(datetime)
            ORDER BY YEAR(datetime)
        """, (store_id,))

        yearly_sales = [
            {
                "year": str(row[0]),
                "orders": row[1],
                "sales": float(row[2])
            }
            for row in cursor.fetchall()
        ]
        # Best-selling products
        cursor.execute("""
            SELECT
                products.name,
                SUM(order_details.quantity),
                SUM(order_details.total_price)
            FROM order_details
            INNER JOIN orders
                ON order_details.order_id = orders.order_id
            INNER JOIN products
                ON order_details.product_id = products.product_id
            WHERE orders.store_id = %s
            GROUP BY products.product_id, products.name
            ORDER BY SUM(order_details.quantity) DESC
            LIMIT 10
        """, (store_id,))

        best_selling_products = [
            {
                "product_name": row[0],
                "quantity_sold": float(row[1]),
                "sales": float(row[2])
            }
            for row in cursor.fetchall()
        ]

        # Sales by payment method
        cursor.execute("""
            SELECT
                payment_method,
                COUNT(order_id),
                COALESCE(SUM(total), 0)
            FROM orders
            WHERE store_id = %s
            GROUP BY payment_method
            ORDER BY payment_method
        """, (store_id,))

        payment_breakdown = [
            {
                "payment_method": row[0],
                "orders": row[1],
                "sales": float(row[2])
            }
            for row in cursor.fetchall()
        ]

        return {
            "total_orders": total_orders,
            "completed_orders": int(completed_orders),
            "cancelled_orders": int(cancelled_orders),
            "pending_orders": int(pending_orders),
            "total_sales": float(total_sales),
            "average_order_value": float(average_order_value),
            "daily_sales": daily_sales,
            "monthly_sales": monthly_sales,
            "yearly_sales": yearly_sales,
            "best_selling_products": best_selling_products,
            "payment_breakdown": payment_breakdown
        }

    finally:
        cursor.close()


# Supplier Management Functions

def get_all_suppliers(connection):
    cursor = connection.cursor()

    try:
        cursor.execute("""
            SELECT
                supplier_id,
                supplier_name,
                contact_person,
                phone,
                email,
                address,
                notes,
                created_at
            FROM suppliers
            ORDER BY supplier_id DESC
        """)

        response = []

        for row in cursor.fetchall():
            response.append({
                "supplier_id": row[0],
                "supplier_name": row[1],
                "contact_person": row[2],
                "phone": row[3],
                "email": row[4],
                "address": row[5],
                "notes": row[6],
                "created_at": row[7].strftime("%Y-%m-%d %H:%M:%S")
                    if row[7] else None
            })

        return response

    finally:
        cursor.close()


def insert_supplier(connection, supplier):
    cursor = connection.cursor()

    try:
        cursor.execute("""
            INSERT INTO suppliers (
                supplier_name,
                contact_person,
                phone,
                email,
                address,
                notes
            )
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            supplier["supplier_name"].strip(),
            supplier.get("contact_person") or None,
            supplier.get("phone") or None,
            supplier.get("email") or None,
            supplier.get("address") or None,
            supplier.get("notes") or None
        ))

        supplier_id = cursor.lastrowid
        connection.commit()

        return supplier_id

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()


def update_supplier(connection, supplier):
    cursor = connection.cursor()

    try:
        cursor.execute("""
            UPDATE suppliers
            SET supplier_name = %s,
                contact_person = %s,
                phone = %s,
                email = %s,
                address = %s,
                notes = %s
            WHERE supplier_id = %s
        """, (
            supplier["supplier_name"].strip(),
            supplier.get("contact_person") or None,
            supplier.get("phone") or None,
            supplier.get("email") or None,
            supplier.get("address") or None,
            supplier.get("notes") or None,
            supplier["supplier_id"]
        ))

        connection.commit()

        return cursor.rowcount > 0

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()


def delete_supplier(connection, supplier_id):
    cursor = connection.cursor()

    try:
        cursor.execute("""
            SELECT COUNT(*)
            FROM purchase_orders
            WHERE supplier_id = %s
        """, (supplier_id,))

        if cursor.fetchone()[0] > 0:
            raise ValueError(
                "This supplier has purchase orders and cannot be deleted."
            )

        cursor.execute("""
            DELETE FROM suppliers
            WHERE supplier_id = %s
        """, (supplier_id,))

        deleted = cursor.rowcount > 0
        connection.commit()

        return deleted

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


def create_purchase_order(connection, supplier_id, items, user_id):
    cursor = connection.cursor()

    try:
        connection.begin()

        cursor.execute("""
            SELECT supplier_id
            FROM suppliers
            WHERE supplier_id = %s
            FOR UPDATE
        """, (supplier_id,))

        if cursor.fetchone() is None:
            raise ValueError("Selected supplier does not exist.")

        if not isinstance(items, list) or not items:
            raise ValueError("Please add at least one product.")

        validated_items = []
        total_amount = Decimal("0.00")
        seen_products = set()

        for item in items:
            product_id = int(item.get("product_id"))
            quantity = Decimal(str(item.get("quantity", "")))
            purchase_price = Decimal(str(item.get("purchase_price", "")))

            if product_id <= 0:
                raise ValueError("Invalid product.")

            if product_id in seen_products:
                raise ValueError("A product cannot be added more than once.")

            seen_products.add(product_id)

            if not quantity.is_finite() or quantity <= 0:
                raise ValueError("Quantity must be greater than zero.")

            if not purchase_price.is_finite() or purchase_price < 0:
                raise ValueError("Purchase price cannot be negative.")

            quantity = quantity.quantize(Decimal("0.001"))
            purchase_price = purchase_price.quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            if quantity <= 0:
                raise ValueError("Invalid product quantity.")

            cursor.execute("""
                SELECT product_id
                FROM products
                WHERE product_id = %s
            """, (product_id,))

            if cursor.fetchone() is None:
                raise ValueError("A selected product does not exist.")

            line_total = (quantity * purchase_price).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            total_amount += line_total

            validated_items.append((
                product_id,
                quantity,
                purchase_price
            ))

        total_amount = total_amount.quantize(Decimal("0.01"))

        cursor.execute("""
            INSERT INTO purchase_orders (
                supplier_id,
                created_by,
                total_amount,
                status
            )
            VALUES (%s, %s, %s, 'Pending')
        """, (supplier_id, user_id, total_amount))

        purchase_order_id = cursor.lastrowid

        for product_id, quantity, purchase_price in validated_items:
            cursor.execute("""
                INSERT INTO purchase_order_items (
                    purchase_order_id,
                    product_id,
                    quantity_ordered,
                    purchase_price
                )
                VALUES (%s, %s, %s, %s)
            """, (
                purchase_order_id,
                product_id,
                quantity,
                purchase_price
            ))

        connection.commit()

        return {
            "purchase_order_id": purchase_order_id,
            "total_amount": float(total_amount)
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()

def get_all_purchase_orders(connection):
    cursor = connection.cursor()

    try:
        cursor.execute("""
            SELECT
                po.purchase_order_id,
                po.order_date,
                po.status,
                po.total_amount,
                po.supplier_id,
                s.supplier_name,
                poi.item_id,
                poi.product_id,
                p.name,
                poi.quantity_ordered,
                poi.quantity_received,
                poi.purchase_price,
                u.uom_name
            FROM purchase_orders po
            INNER JOIN suppliers s
                ON po.supplier_id = s.supplier_id
            LEFT JOIN purchase_order_items poi
                ON po.purchase_order_id = poi.purchase_order_id
            LEFT JOIN products p
                ON poi.product_id = p.product_id
            LEFT JOIN uom u
                ON p.uom_id = u.uom_id
            ORDER BY po.purchase_order_id DESC, poi.item_id
        """)

        orders = {}

        for row in cursor.fetchall():
            (
                purchase_order_id,
                order_date,
                status,
                total_amount,
                supplier_id,
                supplier_name,
                item_id,
                product_id,
                product_name,
                quantity_ordered,
                quantity_received,
                purchase_price,
                uom_name
            ) = row

            if purchase_order_id not in orders:
                orders[purchase_order_id] = {
                    "purchase_order_id": purchase_order_id,
                    "order_date": order_date.strftime("%Y-%m-%d %H:%M:%S")
                        if order_date else None,
                    "status": status,
                    "total_amount": float(total_amount),
                    "supplier_id": supplier_id,
                    "supplier_name": supplier_name,
                    "items": []
                }

            if item_id is not None:
                orders[purchase_order_id]["items"].append({
                    "item_id": item_id,
                    "product_id": product_id,
                    "product_name": product_name,
                    "quantity_ordered": float(quantity_ordered),
                    "quantity_received": float(quantity_received),
                    "purchase_price": float(purchase_price),
                    "uom_name": uom_name
                })

        return list(orders.values())

    finally:
        cursor.close()

def receive_purchase_order_item(connection, item_id, quantity, user_id):
    from decimal import Decimal, InvalidOperation

    cursor = connection.cursor()

    try:
        received_quantity = Decimal(str(quantity))

        if not received_quantity.is_finite() or received_quantity <= 0:
            raise ValueError("Received quantity must be greater than zero.")

        received_quantity = received_quantity.quantize(Decimal("0.001"))

        connection.begin()

        cursor.execute("""
            SELECT
                poi.purchase_order_id,
                poi.product_id,
                poi.quantity_ordered,
                poi.quantity_received,
                po.status
            FROM purchase_order_items poi
            INNER JOIN purchase_orders po
                ON poi.purchase_order_id = po.purchase_order_id
            WHERE poi.item_id = %s
            FOR UPDATE
        """, (item_id,))

        item = cursor.fetchone()

        if item is None:
            raise ValueError("Purchase order item not found.")

        purchase_order_id, product_id, ordered, already_received, status = item

        if status == "Cancelled":
            raise ValueError("Cannot receive items from a cancelled purchase order.")

        if status == "Received":
            raise ValueError("This purchase order is already fully received.")

        remaining = Decimal(str(ordered)) - Decimal(str(already_received))

        if received_quantity > remaining:
            raise ValueError(
                f"Received quantity exceeds the remaining quantity ({remaining})."
            )

        cursor.execute("""
            UPDATE purchase_order_items
            SET quantity_received = quantity_received + %s
            WHERE item_id = %s
        """, (received_quantity, item_id))

        cursor.execute("""
            INSERT INTO purchase_order_receipts
                (item_id, quantity_received, received_by)
            VALUES (%s, %s, %s)
        """, (item_id, received_quantity, user_id))

        cursor.execute("""
            INSERT IGNORE INTO inventory
                (product_id, current_stock, minimum_stock)
            VALUES (%s, 0, 0)
        """, (product_id,))

        cursor.execute("""
            SELECT current_stock
            FROM inventory
            WHERE product_id = %s
            FOR UPDATE
        """, (product_id,))

        current_stock = Decimal(str(cursor.fetchone()[0]))
        new_stock = current_stock + received_quantity

        cursor.execute("""
            UPDATE inventory
            SET current_stock = %s,
                updated_at = CURRENT_TIMESTAMP
            WHERE product_id = %s
        """, (new_stock, product_id))

        cursor.execute("""
            SELECT name
            FROM products
            WHERE product_id = %s
        """, (product_id,))

        product_name = cursor.fetchone()[0]

        cursor.execute("""
            INSERT INTO stock_transactions
                (product_id, product_name, movement_type, quantity,
                 reason, order_id, user_id)
            VALUES (%s, %s, 'IN', %s, %s, NULL, %s)
        """, (
            product_id,
            product_name,
            received_quantity,
            f"Purchase Order #{purchase_order_id} received",
            user_id
        ))

        cursor.execute("""
            SELECT
                SUM(quantity_ordered),
                SUM(quantity_received)
            FROM purchase_order_items
            WHERE purchase_order_id = %s
        """, (purchase_order_id,))

        total_ordered, total_received = cursor.fetchone()

        if Decimal(str(total_received)) >= Decimal(str(total_ordered)):
            new_status = "Received"
        elif Decimal(str(total_received)) > 0:
            new_status = "Partially Received"
        else:
            new_status = "Pending"

        cursor.execute("""
            UPDATE purchase_orders
            SET status = %s
            WHERE purchase_order_id = %s
        """, (new_status, purchase_order_id))

        connection.commit()

        return {
            "purchase_order_id": purchase_order_id,
            "item_id": item_id,
            "product_id": product_id,
            "quantity_received": float(received_quantity),
            "current_stock": float(new_stock),
            "status": new_status
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
