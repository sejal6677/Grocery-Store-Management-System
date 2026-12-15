document.addEventListener("DOMContentLoaded", function () {
    loadSuppliers();

    document.getElementById("addSupplierButton")
        .addEventListener("click", openAddSupplierModal);

    document.getElementById("saveSupplier")
        .addEventListener("click", saveSupplier);

    document.getElementById("supplierSearch")
        .addEventListener("input", filterSuppliers);

    document.getElementById("suppliersTableBody")
        .addEventListener("click", handleSupplierActions);
});

let suppliersList = [];


async function loadSuppliers() {
    const tableBody = document.getElementById("suppliersTableBody");

    try {
        const response = await fetch("/api/suppliers", {
            method: "GET",
            credentials: "same-origin"
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (response.status === 403) {
            window.location.href = "/dashboard";
            return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to load suppliers.");
        }

        suppliersList = result.suppliers || [];
        displaySuppliers(suppliersList);

    } catch (error) {
        console.error("Supplier loading error:", error);
        tableBody.innerHTML =
            '<tr><td colspan="6">Unable to load suppliers.</td></tr>';
    }
}


function displaySuppliers(suppliers) {
    const tableBody = document.getElementById("suppliersTableBody");

    if (!suppliers.length) {
        tableBody.innerHTML =
            '<tr><td colspan="6">No suppliers found.</td></tr>';
        return;
    }

    tableBody.innerHTML = suppliers.map(supplier => `
        <tr>
            <td>${escapeHTML(supplier.supplier_name)}</td>
            <td>${escapeHTML(supplier.contact_person || "-")}</td>
            <td>${escapeHTML(supplier.phone || "-")}</td>
            <td>${escapeHTML(supplier.email || "-")}</td>
            <td>${escapeHTML(supplier.address || "-")}</td>
            <td>
                <button
                    class="btn btn-sm btn-info edit-supplier"
                    data-id="${supplier.supplier_id}">
                    Edit
                </button>

                <button
                    class="btn btn-sm btn-danger delete-supplier"
                    data-id="${supplier.supplier_id}">
                    Delete
                </button>

                <button
                    class="btn btn-sm btn-success supplier-history"
                    data-id="${supplier.supplier_id}">
                    Purchase History
                </button>
            </td>
        </tr>
    `).join("");
}


function filterSuppliers() {
    const searchValue = document.getElementById("supplierSearch")
        .value.trim().toLowerCase();

    const filteredSuppliers = suppliersList.filter(supplier =>
        String(supplier.supplier_name || "").toLowerCase().includes(searchValue) ||
        String(supplier.contact_person || "").toLowerCase().includes(searchValue) ||
        String(supplier.phone || "").toLowerCase().includes(searchValue) ||
        String(supplier.email || "").toLowerCase().includes(searchValue)
    );

    displaySuppliers(filteredSuppliers);
}


function openAddSupplierModal() {
    document.getElementById("supplierForm").reset();
    document.getElementById("supplierId").value = "";

    document.getElementById("supplierModalTitle").textContent =
        "Add New Supplier";

    $("#supplierModal").modal("show");
}


function openEditSupplierModal(supplierId) {
    const supplier = suppliersList.find(
        item => Number(item.supplier_id) === Number(supplierId)
    );

    if (!supplier) {
        alert("Supplier not found.");
        return;
    }

    document.getElementById("supplierId").value = supplier.supplier_id;
    document.getElementById("supplierName").value = supplier.supplier_name;
    document.getElementById("supplierContactPerson").value =
        supplier.contact_person || "";
    document.getElementById("supplierPhone").value = supplier.phone || "";
    document.getElementById("supplierEmail").value = supplier.email || "";
    document.getElementById("supplierAddress").value = supplier.address || "";
    document.getElementById("supplierNotes").value = supplier.notes || "";

    document.getElementById("supplierModalTitle").textContent =
        "Edit Supplier";

    $("#supplierModal").modal("show");
}


async function saveSupplier() {
    const supplierId = document.getElementById("supplierId").value;

    const supplier = {
        supplier_name: document.getElementById("supplierName").value.trim(),
        contact_person: document.getElementById("supplierContactPerson").value.trim(),
        phone: document.getElementById("supplierPhone").value.trim(),
        email: document.getElementById("supplierEmail").value.trim(),
        address: document.getElementById("supplierAddress").value.trim(),
        notes: document.getElementById("supplierNotes").value.trim()
    };

    if (!supplier.supplier_name) {
        alert("Supplier name is required.");
        return;
    }

    const url = supplierId
        ? `/api/suppliers/${supplierId}`
        : "/api/suppliers";

    const method = supplierId ? "PUT" : "POST";

    try {
        const response = await fetch(url, {
            method: method,
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(supplier)
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (response.status === 403) {
            window.location.href = "/dashboard";
            return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to save supplier.");
        }

        $("#supplierModal").modal("hide");
        document.getElementById("supplierForm").reset();

        await loadSuppliers();
        showSupplierMessage(result.message, "success");

    } catch (error) {
        console.error("Save supplier error:", error);
        alert(error.message);
    }
}


async function handleSupplierActions(event) {
    const editButton = event.target.closest(".edit-supplier");
    const deleteButton = event.target.closest(".delete-supplier");
    const historyButton = event.target.closest(".supplier-history");

    if (historyButton) {
        openSupplierHistory(historyButton.dataset.id);
        return;
    }

    if (editButton) {
        openEditSupplierModal(editButton.dataset.id);
        return;
    }

    if (deleteButton) {
        const supplierId = deleteButton.dataset.id;

        if (!confirm("Are you sure you want to delete this supplier?")) {
            return;
        }

        await deleteSupplier(supplierId);
    }
}


async function openSupplierHistory(supplierId) {
    const supplier = suppliersList.find(
        item => String(item.supplier_id) === String(supplierId)
    );

    if (!supplier) {
        alert("Supplier not found.");
        return;
    }

    const title = document.getElementById("supplierHistoryTitle");
    const summary = document.getElementById("supplierHistorySummary");
    const tableBody = document.getElementById("supplierHistoryTableBody");
    const message = document.getElementById("supplierHistoryMessage");

    title.textContent = `Purchase History - ${supplier.supplier_name}`;
    summary.innerHTML = "";
    message.textContent = "";
    tableBody.innerHTML = '<tr><td colspan="5">Loading purchase history...</td></tr>';

    $("#supplierHistoryModal").modal("show");

    try {
        const response = await fetch("/api/purchase-orders", {
            method: "GET",
            credentials: "same-origin"
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (response.status === 403) {
            window.location.href = "/dashboard";
            return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to load purchase history.");
        }

        const orders = (result.purchase_orders || []).filter(
            order => String(order.supplier_id) === String(supplierId)
        );

        const activeOrders = orders.filter(order => order.status !== "Cancelled");
        const totalValue = activeOrders.reduce(
            (sum, order) => sum + Number(order.total_amount || 0), 0
        );

        const countStatus = status =>
            orders.filter(order => order.status === status).length;

        summary.innerHTML = `
            <div class="col-sm-3">
                <div class="well">
                    <strong>Total Orders</strong>
                    <h3>${orders.length}</h3>
                </div>
            </div>
            <div class="col-sm-3">
                <div class="well">
                    <strong>Total PO Value</strong>
                    <h3>${formatSupplierCurrency(totalValue)}</h3>
                </div>
            </div>
            <div class="col-sm-3">
                <div class="well">
                    <strong>Pending</strong>
                    <h3>${countStatus("Pending")}</h3>
                </div>
            </div>
            <div class="col-sm-3">
                <div class="well">
                    <strong>Received</strong>
                    <h3>${countStatus("Received")}</h3>
                </div>
            </div>
            <div class="col-sm-3">
                <div class="well">
                    <strong>Partially Received</strong>
                    <h3>${countStatus("Partially Received")}</h3>
                </div>
            </div>
            <div class="col-sm-3">
                <div class="well">
                    <strong>Cancelled</strong>
                    <h3>${countStatus("Cancelled")}</h3>
                </div>
            </div>
        `;

        if (orders.length === 0) {
            tableBody.innerHTML =
                '<tr><td colspan="5" class="text-center">No purchase orders found for this supplier.</td></tr>';
            return;
        }

        tableBody.innerHTML = orders.map(order => {
            const products = (order.items || []).map(item => `
                <div>
                    ${escapeHTML(item.product_name)}:
                    ${Number(item.quantity_received || 0)} /
                    ${Number(item.quantity_ordered || 0)}
                    ${escapeHTML(item.uom_name || "")} received
                </div>
            `).join("");

            return `
                <tr>
                    <td>#${Number(order.purchase_order_id)}</td>
                    <td>${escapeHTML(order.order_date || "-")}</td>
                    <td>${products || "-"}</td>
                    <td>${formatSupplierCurrency(order.total_amount)}</td>
                    <td>${escapeHTML(order.status || "-")}</td>
                </tr>
            `;
        }).join("");

    } catch (error) {
        console.error("Supplier purchase history error:", error);
        tableBody.innerHTML =
            '<tr><td colspan="5" class="text-center text-danger">Unable to load purchase history.</td></tr>';
        message.textContent = error.message;
    }
}


function formatSupplierCurrency(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(amount) || 0);
}

async function deleteSupplier(supplierId) {
    try {
        const response = await fetch(`/api/suppliers/${supplierId}`, {
            method: "DELETE",
            credentials: "same-origin"
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (response.status === 403) {
            window.location.href = "/dashboard";
            return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Unable to delete supplier.");
        }

        await loadSuppliers();
        showSupplierMessage(result.message, "success");

    } catch (error) {
        console.error("Delete supplier error:", error);
        showSupplierMessage(error.message, "danger");
    }
}


function showSupplierMessage(message, type) {
    const messageBox = document.getElementById("supplierMessage");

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
