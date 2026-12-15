$(document).ready(function () {

    var suppliers = [];
    var products = [];
    var purchaseOrders = [];

    function escapeHTML(value) {
        return $("<div>").text(value == null ? "" : String(value)).html();
    }

    function showMessage(message, type) {
        $("#purchaseOrderMessage").html(
            '<div class="alert alert-' + type + '">' +
            escapeHTML(message) +
            '</div>'
        );

        if (type === "success") {
            setTimeout(function () {
                $("#purchaseOrderMessage").empty();
            }, 4000);
        }
    }

    function handleApiError(xhr) {
        if (xhr.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (xhr.status === 403) {
            window.location.href = "/dashboard";
            return;
        }

        var message = "Something went wrong.";

        if (xhr.responseJSON && xhr.responseJSON.message) {
            message = xhr.responseJSON.message;
        } else if (xhr.responseJSON && xhr.responseJSON.error) {
            message = xhr.responseJSON.error;
        }

        showMessage(message, "danger");
    }

    function formatCurrency(value) {
        var amount = Number(value || 0);
        return amount.toFixed(2);
    }

    function formatDate(value) {
        if (!value) {
            return "-";
        }

        var date = new Date(value);

        if (isNaN(date.getTime())) {
            return escapeHTML(value);
        }

        return date.toLocaleString("en-IN");
    }

    function getStatusClass(status) {
        switch (status) {
            case "Received":
                return "success";
            case "Partially Received":
                return "warning";
            case "Cancelled":
                return "danger";
            default:
                return "info";
        }
    }

    function loadSuppliers() {
        return $.ajax({
            url: "/api/suppliers",
            method: "GET",
            dataType: "json"
        }).done(function (response) {
            suppliers = response.suppliers || [];

            var options = '<option value="">Select Supplier</option>';

            suppliers.forEach(function (supplier) {
                options += '<option value="' +
                    Number(supplier.supplier_id) + '">' +
                    escapeHTML(supplier.supplier_name) +
                    '</option>';
            });

            $("#poSupplier").html(options);

        }).fail(handleApiError);
    }

    function loadProducts() {
        return $.ajax({
            url: "/getProducts",
            method: "GET",
            dataType: "json"
        }).done(function (response) {
            products = Array.isArray(response) ? response : [];

        }).fail(handleApiError);
    }

    function loadPurchaseOrders() {
        $("#purchaseOrdersTableBody").html(
            '<tr><td colspan="6">Loading purchase orders...</td></tr>'
        );

        return $.ajax({
            url: "/api/purchase-orders",
            method: "GET",
            dataType: "json"
        }).done(function (response) {
            purchaseOrders = response.purchase_orders || [];
            renderPurchaseOrders();

        }).fail(function (xhr) {
            $("#purchaseOrdersTableBody").html(
                '<tr><td colspan="6">Unable to load purchase orders.</td></tr>'
            );
            handleApiError(xhr);
        });
    }

    function renderPurchaseOrders() {
        var search = ($("#purchaseOrderSearch").val() || "").toLowerCase().trim();
        var status = $("#purchaseOrderStatusFilter").val();

        var filteredOrders = purchaseOrders.filter(function (order) {
            var matchesSearch =
                String(order.purchase_order_id).toLowerCase().includes(search) ||
                String(order.supplier_name || "").toLowerCase().includes(search);

            var matchesStatus = !status || order.status === status;

            return matchesSearch && matchesStatus;
        });

        if (filteredOrders.length === 0) {
            $("#purchaseOrdersTableBody").html(
                '<tr><td colspan="6" class="text-center">No purchase orders found.</td></tr>'
            );
            return;
        }

        var rows = "";

        filteredOrders.forEach(function (order) {
            var statusClass = getStatusClass(order.status);

            rows += `
                <tr>
                    <td>#${Number(order.purchase_order_id)}</td>
                    <td>${escapeHTML(order.supplier_name)}</td>
                    <td>${formatDate(order.order_date)}</td>
                    <td>₹${formatCurrency(order.total_amount)}</td>
                    <td>
                        <span class="label label-${statusClass}">
                            ${escapeHTML(order.status)}
                        </span>
                    </td>
                    <td>
                        <button type="button"
                            class="btn btn-xs btn-info view-purchase-order"
                            data-id="${Number(order.purchase_order_id)}">
                            View
                        </button>
                    </td>
                </tr>
            `;
        });

        $("#purchaseOrdersTableBody").html(rows);
    }

    function getProductOptions(selectedId) {
        var options = '<option value="">Select Product</option>';

        products.forEach(function (product) {
            var selected = Number(selectedId) === Number(product.product_id)
                ? " selected"
                : "";

            options += '<option value="' +
                Number(product.product_id) + '"' + selected + '>' +
                escapeHTML(product.name) +
                (product.uom_name ? " (" + escapeHTML(product.uom_name) + ")" : "") +
                '</option>';
        });

        return options;
    }

    function addPurchaseOrderItemRow() {
        var row = `
            <tr class="purchase-order-item-row">
                <td>
                    <select class="form-control po-product" required>
                        ${getProductOptions()}
                    </select>
                </td>
                <td>
                    <input type="number"
                        class="form-control po-quantity"
                        min="0.001"
                        step="0.001"
                        placeholder="Quantity"
                        required>
                </td>
                <td>
                    <input type="number"
                        class="form-control po-price"
                        min="0"
                        step="0.01"
                        placeholder="Purchase price"
                        value="0.00"
                        required>
                </td>
                <td>
                    ₹<span class="po-line-total">0.00</span>
                </td>
                <td>
                    <button type="button"
                        class="btn btn-xs btn-danger remove-po-item">
                        Remove
                    </button>
                </td>
            </tr>
        `;

        $("#purchaseOrderItemsBody").append(row);
        updatePurchaseOrderTotal();
    }

    function updatePurchaseOrderTotal() {
        var total = 0;

        $(".purchase-order-item-row").each(function () {
            var quantity = Number($(this).find(".po-quantity").val()) || 0;
            var price = Number($(this).find(".po-price").val()) || 0;
            var lineTotal = quantity * price;

            $(this).find(".po-line-total").text(formatCurrency(lineTotal));
            total += lineTotal;
        });

        $("#purchaseOrderTotal").text(formatCurrency(total));
    }

    function resetPurchaseOrderForm() {
        $("#purchaseOrderForm")[0].reset();
        $("#purchaseOrderItemsBody").empty();
        $("#purchaseOrderTotal").text("0.00");
        addPurchaseOrderItemRow();
    }

    function createPurchaseOrder() {
        var supplierId = Number($("#poSupplier").val());
        var items = [];
        var usedProducts = {};

        if (!supplierId) {
            alert("Please select a supplier.");
            return;
        }

        $(".purchase-order-item-row").each(function () {
            var productId = Number($(this).find(".po-product").val());
            var quantity = Number($(this).find(".po-quantity").val());
            var price = Number($(this).find(".po-price").val());

            if (!productId || !Number.isFinite(quantity) ||
                !Number.isFinite(price) || quantity <= 0 || price < 0) {
                items = [];
                return false;
            }

            if (usedProducts[productId]) {
                items = [];
                return false;
            }

            usedProducts[productId] = true;

            items.push({
                product_id: productId,
                quantity: quantity,
                purchase_price: price
            });
        });

        if (items.length === 0) {
            alert("Please add valid products. Each product can appear only once.");
            return;
        }

        $("#savePurchaseOrder").prop("disabled", true).text("Creating...");

        $.ajax({
            url: "/api/purchase-orders",
            method: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                supplier_id: supplierId,
                items: items
            })
        }).done(function (response) {
            $("#purchaseOrderModal").modal("hide");

            showMessage(
                response.message || "Purchase order created successfully.",
                "success"
            );

            loadPurchaseOrders();

        }).fail(handleApiError).always(function () {
            $("#savePurchaseOrder")
                .prop("disabled", false)
                .text("Create Purchase Order");
        });
    }

    function findPurchaseOrder(orderId) {
        return purchaseOrders.find(function (order) {
            return Number(order.purchase_order_id) === Number(orderId);
        });
    }

    function showPurchaseOrderDetails(orderId) {
        var order = findPurchaseOrder(orderId);

        if (!order) {
            showMessage("Purchase order not found.", "danger");
            return;
        }

        var itemsHTML = "";

        (order.items || []).forEach(function (item) {
            var ordered = Number(item.quantity_ordered);
            var received = Number(item.quantity_received);
            var remaining = Math.max(0, ordered - received);
            var canReceive = remaining > 0 && order.status !== "Cancelled";

            itemsHTML += `
                <tr>
                    <td>${escapeHTML(item.product_name)}</td>
                    <td>${ordered}</td>
                    <td>${received}</td>
                    <td>${remaining.toFixed(3)}</td>
                    <td>₹${formatCurrency(item.purchase_price)}</td>
                    <td>
                        ${canReceive ? `
                            <button type="button"
                                class="btn btn-xs btn-success open-receive-stock"
                                data-item-id="${Number(item.item_id)}"
                                data-product="${escapeHTML(item.product_name)}"
                                data-remaining="${remaining}">
                                Receive
                            </button>
                        ` : "-"}
                    </td>
                </tr>
            `;
        });

        var html = `
            <div class="row">
                <div class="col-sm-6">
                    <p><strong>PO Number:</strong> #${Number(order.purchase_order_id)}</p>
                    <p><strong>Supplier:</strong> ${escapeHTML(order.supplier_name)}</p>
                </div>
                <div class="col-sm-6">
                    <p><strong>Order Date:</strong> ${formatDate(order.order_date)}</p>
                    <p><strong>Status:</strong> ${escapeHTML(order.status)}</p>
                </div>
            </div>

            <p><strong>Total Amount:</strong> ₹${formatCurrency(order.total_amount)}</p>

            <div class="table-responsive">
                <table class="table table-bordered">
                    <thead>
                        <tr>
                            <th>Product</th>
                            <th>Ordered</th>
                            <th>Received</th>
                            <th>Remaining</th>
                            <th>Purchase Price</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>${itemsHTML}</tbody>
                </table>
            </div>
        `;

        $("#purchaseOrderDetailsBody").html(html);
        $("#purchaseOrderDetailsModal").modal("show");
    }

    function openReceiveModal(itemId, productName, remaining) {
        $("#receiveItemId").val(itemId);
        $("#receiveProductDetails").text("Product: " + productName);
        $("#receiveRemainingQuantity").val(Number(remaining).toFixed(3));
        $("#receiveQuantity").val("").attr("max", remaining);

        $("#receiveStockModal").modal("show");
    }

    function confirmStockReceipt() {
        var itemId = Number($("#receiveItemId").val());
        var quantity = Number($("#receiveQuantity").val());
        var remaining = Number($("#receiveRemainingQuantity").val());

        if (!itemId || !Number.isFinite(quantity) ||
            quantity <= 0 || quantity > remaining) {
            alert("Enter a valid quantity that does not exceed the remaining quantity.");
            return;
        }

        $("#confirmReceiveStock")
            .prop("disabled", true)
            .text("Processing...");

        $.ajax({
            url: "/api/purchase-orders/" + itemId + "/receive",
            method: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                quantity: quantity
            })
        }).done(function (response) {
            $("#receiveStockModal").modal("hide");

            showMessage(
                response.message || "Stock received successfully.",
                "success"
            );

            loadPurchaseOrders().done(function () {
                showPurchaseOrderDetails(response.receipt.purchase_order_id);
            });

        }).fail(handleApiError).always(function () {
            $("#confirmReceiveStock")
                .prop("disabled", false)
                .text("Confirm Receipt");
        });
    }

    $("#createPurchaseOrderButton").on("click", function () {
        resetPurchaseOrderForm();
        $("#purchaseOrderModal").modal("show");
    });

    $("#addPurchaseOrderItem").on("click", function () {
        addPurchaseOrderItemRow();
    });

    $("#purchaseOrderItemsBody").on("click", ".remove-po-item", function () {
        $(this).closest("tr").remove();
        updatePurchaseOrderTotal();
    });

    $("#purchaseOrderItemsBody").on(
        "input change",
        ".po-quantity, .po-price",
        updatePurchaseOrderTotal
    );

    $("#savePurchaseOrder").on("click", createPurchaseOrder);

    $("#purchaseOrderSearch, #purchaseOrderStatusFilter").on(
        "input change",
        renderPurchaseOrders
    );

    $("#purchaseOrdersTableBody").on("click", ".view-purchase-order", function () {
        showPurchaseOrderDetails($(this).data("id"));
    });

    $("#purchaseOrderDetailsBody").on("click", ".open-receive-stock", function () {
        openReceiveModal(
            $(this).data("item-id"),
            $(this).data("product"),
            $(this).data("remaining")
        );
    });

    $("#confirmReceiveStock").on("click", confirmStockReceipt);

    $.when(loadSuppliers(), loadProducts()).done(function () {
        loadPurchaseOrders();
    });

});
