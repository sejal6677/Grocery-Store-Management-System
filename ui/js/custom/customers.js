document.addEventListener("DOMContentLoaded", function () {
    loadCustomers();

    document.getElementById("addCustomerButton")
        .addEventListener("click", openAddCustomerModal);

    document.getElementById("saveCustomer")
        .addEventListener("click", saveCustomer);

    document.getElementById("customerSearch")
        .addEventListener("input", filterCustomers);

    document.getElementById("customersTableBody")
        .addEventListener("click", handleCustomerActions);
});

let customersList = [];


async function loadCustomers() {
    const tableBody = document.getElementById("customersTableBody");

    try {
        const response = await fetch("/api/customers", {
            method: "GET",
            credentials: "same-origin"
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to load customers.");
        }

        customersList = result.customers || [];
        displayCustomers(customersList);

    } catch (error) {
        console.error("Customer loading error:", error);
        tableBody.innerHTML =
            '<tr><td colspan="5">Unable to load customers.</td></tr>';
    }
}


function displayCustomers(customers) {
    const tableBody = document.getElementById("customersTableBody");

    if (!customers.length) {
        tableBody.innerHTML =
            '<tr><td colspan="5">No customers found.</td></tr>';
        return;
    }

    tableBody.innerHTML = customers.map(customer => `
        <tr>
            <td>${escapeHTML(customer.customer_name)}</td>
            <td>${escapeHTML(customer.phone)}</td>
            <td>${escapeHTML(customer.email || "-")}</td>
            <td>${escapeHTML(customer.address || "-")}</td>
            <td>
                <button
                    class="btn btn-sm btn-info edit-customer"
                    data-id="${customer.customer_id}">
                    Edit
                </button>

                <button
                    class="btn btn-sm btn-danger delete-customer"
                    data-id="${customer.customer_id}">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");
}


function filterCustomers() {
    const searchValue = document.getElementById("customerSearch")
        .value.trim().toLowerCase();

    const filteredCustomers = customersList.filter(customer =>
        String(customer.customer_name || "").toLowerCase().includes(searchValue) ||
        String(customer.phone || "").toLowerCase().includes(searchValue)
    );

    displayCustomers(filteredCustomers);
}


function openAddCustomerModal() {
    document.getElementById("customerForm").reset();
    document.getElementById("customerId").value = "";
    document.getElementById("customerModalTitle").textContent =
        "Add New Customer";

    $("#customerModal").modal("show");
}


function openEditCustomerModal(customerId) {
    const customer = customersList.find(
        item => Number(item.customer_id) === Number(customerId)
    );

    if (!customer) {
        alert("Customer not found.");
        return;
    }

    document.getElementById("customerId").value = customer.customer_id;
    document.getElementById("customerName").value = customer.customer_name;
    document.getElementById("customerPhone").value = customer.phone;
    document.getElementById("customerEmail").value = customer.email || "";
    document.getElementById("customerAddress").value = customer.address || "";

    document.getElementById("customerModalTitle").textContent =
        "Edit Customer";

    $("#customerModal").modal("show");
}


async function saveCustomer() {
    const customerId = document.getElementById("customerId").value;

    const customer = {
        customer_name: document.getElementById("customerName").value.trim(),
        phone: document.getElementById("customerPhone").value.trim(),
        email: document.getElementById("customerEmail").value.trim(),
        address: document.getElementById("customerAddress").value.trim()
    };

    if (!customer.customer_name || !customer.phone) {
        alert("Customer name and phone number are required.");
        return;
    }

    const url = customerId
        ? `/api/customers/${customerId}`
        : "/api/customers";

    const method = customerId ? "PUT" : "POST";

    try {
        const response = await fetch(url, {
            method: method,
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(customer)
        });

        const result = await response.json();

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to save customer.");
        }

        $("#customerModal").modal("hide");
        document.getElementById("customerForm").reset();

        await loadCustomers();
        showCustomerMessage(result.message, "success");

    } catch (error) {
        console.error("Save customer error:", error);
        alert(error.message);
    }
}


async function handleCustomerActions(event) {
    const editButton = event.target.closest(".edit-customer");
    const deleteButton = event.target.closest(".delete-customer");

    if (editButton) {
        openEditCustomerModal(editButton.dataset.id);
        return;
    }

    if (deleteButton) {
        const customerId = deleteButton.dataset.id;

        if (!confirm("Are you sure you want to delete this customer?")) {
            return;
        }

        await deleteCustomer(customerId);
    }
}


async function deleteCustomer(customerId) {
    try {
        const response = await fetch(`/api/customers/${customerId}`, {
            method: "DELETE",
            credentials: "same-origin"
        });

        const result = await response.json();

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to delete customer.");
        }

        await loadCustomers();
        showCustomerMessage(result.message, "success");

    } catch (error) {
        console.error("Delete customer error:", error);
        alert(error.message);
    }
}


function showCustomerMessage(message, type) {
    const messageBox = document.getElementById("customerMessage");

    messageBox.innerHTML = `
        <div class="alert alert-${type === "success" ? "success" : "danger"}">
            ${escapeHTML(message)}
        </div>
    `;

    setTimeout(() => {
        messageBox.innerHTML = "";
    }, 3000);
}


function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        }[character];
    });
}
