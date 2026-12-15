# Grocery Store Management System

A web-based grocery store management application built with Python, Flask, MySQL, and JavaScript. It helps manage products, inventory, customers, orders, and sales information through a centralized dashboard.

This project started with an existing Grocery Store Management System. The application was subsequently enhanced with additional functionality, improved backend operations, store-level data management, and dashboard reporting.

## Features

### 1. Authentication and User Management
- Session-based user authentication.
- Role-based access for Admin, Staff, and Cashier.
- Protected application routes and backend operations.

### 2. Product Management
- Add and manage grocery products.
- Maintain product information and pricing.
- View and update product records.

### 3. Inventory Management
- Track available stock quantities.
- Configure minimum stock levels.
- Identify low-stock products.
- Maintain stock transaction records.

### 4. Customer Management
- Add and manage customer information.
- Associate customers with their respective stores.

### 5. Order Management
- Create and manage customer orders.
- Calculate order totals.
- Track order statuses:
  - Pending
  - Completed
  - Cancelled

### 6. Dashboard and Sales Reporting
- View total orders and sales.
- Monitor completed, pending, and cancelled orders.
- Calculate average order value.
- View sales summaries and reporting information.

### 7. Multi-Store Management
- Support multiple store accounts.
- Associate users and business records with their respective stores.
- Separate store data through store-level filtering.

## Technology Stack

| Category | Technologies |
|---|---|
| Backend | Python, Flask |
| Database | MySQL |
| Database Connectivity | PyMySQL |
| Frontend | HTML, CSS, JavaScript |
| UI Framework | Bootstrap, jQuery |
| Configuration | python-dotenv |

## Project Structure

```text
Grocery_store_management/
│
├── backend/
│   ├── manage_functions.py
│   └── sql_connect.py
│
├── ui/
│   ├── index.html
│   ├── css/
│   ├── js/
│   └── ...
│
├── server.py
├── requirements.txt
├── README.md
└── .gitignore
```

## Installation and Setup

### Prerequisites

- Python 3.x
- MySQL Server
- Git

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd Grocery_store_management
```

### 2. Create and activate a virtual environment

```bash
python -m venv venv
```

Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure the MySQL database

Start your MySQL server and create the database:

```sql
CREATE DATABASE grocery_store;
```

Import the database schema and required initial data using the SQL setup file provided with the project, if included.

### 5. Configure environment variables

Create a local `.env` file in the project root:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
FLASK_SECRET_KEY=replace_with_a_strong_random_secret
```

Replace the example values with your own local configuration.

**Important:** Never upload your actual `.env` file, database passwords, or secret keys to GitHub.

### 6. Run the application

```bash
python server.py
```

### 7. Open the application

Visit:

http://127.0.0.1:5000

## My Contributions

My work focused on enhancing the existing application through:

- Improving authentication and role-based access management.
- Developing inventory tracking and low-stock monitoring.
- Extending customer and order management functionality.
- Implementing store-level data separation.
- Improving dashboard statistics and sales reporting.
- Integrating frontend components with Flask backend APIs.
- Improving the application's user interface and workflow.

## Learning Outcomes

This project provided practical experience in:

- Python and Flask application development.
- MySQL database integration.
- Backend API development.
- Frontend and backend integration.
- Database relationships and CRUD operations.
- Authentication and access control.
- Debugging and extending an existing application.

## Author

**Sejal Sanjay Mali**

- GitHub: https://github.com/sejal6677
- LinkedIn: https://www.linkedin.com/in/sejal-mali-606092285

## Project Status

Developed and enhanced as part of practical software development and live project learning.