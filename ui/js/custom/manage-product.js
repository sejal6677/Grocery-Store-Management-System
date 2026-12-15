
var productModal = $("#productModal");

// Escape text before displaying database values in HTML.
function escapeHtml(value) {
    return $("<div>").text(value == null ? "" : value).html();
}

// Load and display all products.
function loadProducts() {
    $.get(productListApiUrl)
        .done(function (response) {
            var table = "";

            $.each(response, function (index, product) {
                table += `
                    <tr data-id="${escapeHtml(product.product_id)}"
                        data-name="${escapeHtml(product.name)}"
                        data-unit="${escapeHtml(product.uom_id)}"
                        data-price="${escapeHtml(product.price_per_unit)}">
                        <td>${escapeHtml(product.name)}</td>
                        <td>${escapeHtml(product.uom_name)}</td>
                        <td>${escapeHtml(product.price_per_unit)}</td>
                        <td>
                            <button type="button" class="btn btn-xs btn-danger delete-product">Delete</button>
                            <button type="button" class="btn btn-xs btn-primary edit-product">Edit</button>
                        </td>
                    </tr>`;
            });

            $(".table-bordered tbody").html(table);
        })
        .fail(function (xhr) {
            console.error("Product loading error:", xhr.responseText);
            alert("Could not load products. Please check the browser console.");
        });
}

// Load units from the database.
function loadUOM(selectedUnit) {
    $.get(uomListApiUrl)
        .done(function (response) {
            var options = '<option value="">--Select--</option>';

            $.each(response, function (index, uom) {
                options += `<option value="${escapeHtml(uom.uom_id)}">${escapeHtml(uom.uom_name)}</option>`;
            });

            $("#uoms").html(options);
            $("#uoms").val(selectedUnit || "");
        })
        .fail(function (xhr) {
            console.error("Unit loading error:", xhr.responseText);
            alert("Could not load product units.");
        });
}

$(function () {

    // Initially display products.
    loadProducts();

    // Open an existing product for editing.
    $(document).on("click", ".edit-product", function () {
        var row = $(this).closest("tr");

        $("#id").val(row.attr("data-id"));
        $("#name").val(row.attr("data-name"));
        $("#price").val(row.attr("data-price"));

        productModal.data("selected-uom", row.attr("data-unit"));
        productModal.find(".modal-title").text("Edit Product");
        productModal.modal("show");
    });

    // Load units whenever the product modal opens.
    productModal.on("show.bs.modal", function () {
        loadUOM(productModal.data("selected-uom"));
    });

    // Reset the form when the modal closes.
    productModal.on("hidden.bs.modal", function () {
        $("#productForm")[0].reset();

        // IMPORTANT: Empty ID means a new product.
        $("#id").val("");

        productModal.removeData("selected-uom");
        productModal.find(".modal-title").text("Add New Product");
    });

    // Save a new product or update an existing one.
    $("#saveProduct").on("click", function () {
        var productId = $("#id").val();
        var productName = $("#name").val().trim();
        var uomId = $("#uoms").val();
        var price = $("#price").val().trim();

        if (!productName || !uomId || price === "") {
            alert("Please fill in all product details.");
            return;
        }

        if (isNaN(price) || Number(price) < 0) {
            alert("Please enter a valid product price.");
            return;
        }

        var requestPayload = {
            product_id: productId || null,
            product_name: productName,
            uom_id: uomId,
            price_per_unit: price
        };

        var apiUrl = productId
            ? productUpdateApiUrl
            : productSaveApiUrl;

        var saveButton = $(this);
        saveButton.prop("disabled", true);

        $.ajax({
            method: "POST",
            url: apiUrl,
            data: {
                data: JSON.stringify(requestPayload)
            }
        })
        .done(function () {
            alert(productId
                ? "Product updated successfully!"
                : "Product added successfully!");

            productModal.modal("hide");
            loadProducts();
        })
        .fail(function (xhr) {
            console.error("Product save error:", xhr.responseText);
            alert("Could not save the product. Please check the browser console.");
        })
        .always(function () {
            saveButton.prop("disabled", false);
        });
    });

    // Delete a product.
    $(document).on("click", ".delete-product", function () {
        var row = $(this).closest("tr");
        var productId = row.attr("data-id");
        var productName = row.attr("data-name");

        if (!confirm("Are you sure you want to delete " + productName + "?")) {
            return;
        }

        $.ajax({
            method: "POST",
            url: productDeleteApiUrl,
            data: {
                product_id: productId
            }
        })
        .done(function () {
            alert("Product deleted successfully!");
            loadProducts();
        })
        .fail(function (xhr) {
            console.error("Product delete error:", xhr.responseText);
            alert("Could not delete the product. Please check the browser console.");
        });
    });
});
