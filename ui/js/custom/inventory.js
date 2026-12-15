document.addEventListener("DOMContentLoaded", function () {
    loadInventory();
});

function loadInventory() {
    fetch("/api/inventory", {
        method: "GET",
        credentials: "same-origin"
    })
    .then(response => {
        if (response.status === 401) {
            window.location.href = "/login";
            throw new Error("Please login first.");
        }

        if (!response.ok) {
            throw new Error("Failed to fetch inventory.");
        }

        return response.json();
    })
    .then(data => {
        if (!data.success) {
            throw new Error(data.message || "Unable to load inventory.");
        }

        displayInventory(data.inventory);
    })
    .catch(error => {
        console.error("Inventory error:", error);

        document.getElementById("inventoryTableBody").innerHTML = `
            <tr>
                <td colspan="7" class="text-center">
                    Unable to load inventory. Please try again.
                </td>
            </tr>
        `;
    });
}

function displayInventory(inventory) {
    const tableBody = document.getElementById("inventoryTableBody");

    let totalProducts = inventory.length;
    let lowStock = 0;
    let outOfStock = 0;

    tableBody.innerHTML = "";

    if (inventory.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center">
                    No products found.
                </td>
            </tr>
        `;
    }

    inventory.forEach(item => {
        if (item.current_stock <= 0) {
            outOfStock++;
        } else if (item.current_stock <= item.minimum_stock) {
            lowStock++;
        }

        let statusClass = "label-success";

        if (item.status === "Out of Stock") {
            statusClass = "label-danger";
        } else if (item.status === "Low Stock") {
            statusClass = "label-warning";
        }

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${escapeHTML(item.name)}</td>
            <td>${escapeHTML(item.uom_name)}</td>
            <td>${Number(item.current_stock).toFixed(3)}</td>
            <td>${Number(item.minimum_stock).toFixed(3)}</td>
            <td>
                <span class="label ${statusClass}">
                    ${escapeHTML(item.status)}
                </span>
            </td>
            <td>${escapeHTML(item.updated_at || "N/A")}</td>
            <td>
    <button class="btn btn-xs btn-success stock-action"
        data-product-id="${item.product_id}"
        data-action="add">
        Add Stock
    </button>

    <button class="btn btn-xs btn-danger stock-action"
        data-product-id="${item.product_id}"
        data-action="reduce">
        Reduce Stock
    </button>
    <button class="btn btn-xs btn-primary minimum-stock-action"
    data-product-id="${item.product_id}"
    data-minimum-stock="${item.minimum_stock}">
    Edit Minimum Stock
</button>
</td>
        `;

        tableBody.appendChild(row);
    });

    document.getElementById("totalProducts").textContent = totalProducts;
    document.getElementById("lowStockProducts").textContent = lowStock;
    document.getElementById("outOfStockProducts").textContent = outOfStock;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (character) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character];
    });
}
document.getElementById("inventoryTableBody")
    .addEventListener("click", function (event) {

        const button = event.target.closest(".stock-action, .minimum-stock-action");

        if (!button) return;
        if (button.classList.contains("minimum-stock-action")) {
    const productId = button.dataset.productId;
    const currentMinimum = button.dataset.minimumStock;

    const minimumStock = prompt(
        "Enter minimum stock level:",
        currentMinimum
    );

    if (minimumStock === null) return;

    const parsedMinimum = Number(minimumStock);

    if (!Number.isFinite(parsedMinimum) || parsedMinimum < 0) {
        alert("Please enter a valid minimum stock value (0 or greater).");
        return;
    }

    updateMinimumStock(productId, parsedMinimum);
    return;
}

        const productId = button.dataset.productId;
        const action = button.dataset.action;

        const quantity = prompt(
            action === "add"
                ? "Enter quantity to add:"
                : "Enter quantity to reduce:"
        );

        if (quantity === null) return;

        const parsedQuantity = Number(quantity);

        if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
            alert("Please enter a valid quantity greater than zero.");
            return;
        }

        updateStock(productId, action, parsedQuantity);
    });


function updateStock(productId, action, quantity) {

    fetch("/api/inventory/update-stock", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            product_id: productId,
            action: action,
            quantity: quantity
        })
    })
    .then(response => response.json().then(data => ({
        status: response.status,
        data: data
    })))
    .then(result => {

        if (!result.data.success) {
            throw new Error(result.data.message || "Stock update failed.");
        }

        alert(result.data.message);
        loadInventory();
    })
    .catch(error => {
        console.error("Stock update error:", error);
        alert(error.message);
    });
}

function updateMinimumStock(productId, minimumStock) {
    fetch("/api/inventory/update-minimum-stock", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            product_id: productId,
            minimum_stock: minimumStock
        })
    })
    .then(response => response.json())
    .then(data => {
        if (!data.success) {
            throw new Error(data.message || "Minimum stock update failed.");
        }

        alert(data.message);
        loadInventory();
    })
    .catch(error => {
        console.error("Minimum stock error:", error);
        alert(error.message);
    });
}