import pymysql
import os

def connect_sql():

    return pymysql.connect(
        host=os.getenv("DB_HOST", "localhost"),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database="grocery_store",
        cursorclass=pymysql.cursors.Cursor,
        autocommit=False
    )