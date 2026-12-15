var productPrices = {};

$(function () {

    // Load products
    $.get(productListApiUrl, function (response) {
        productPrices = {};

        if (response) {
            var options = '<option value="">--Choose--</option>';

            $.each(response, function (index, product) {
                options += '<option value="' + product.product_id + '">' +
                    product.name + '</option>';

                productPrices[product.product_id] = product.price_per_unit;
            });

            $(".product-box").find("select").empty().html(options);

            // Automatically add the first product row
            $("#addMoreButton").trigger("click");
        }
    });

    // Load customers
$.get('/api/customers', function (response) {
    var customerOptions = '<option value="">-- Select Customer --</option>';

    var customers = response.customers || [];

    if (customers.length > 0) {
        $.each(customers, function (index, customer) {
            customerOptions +=
                '<option value="' + customer.customer_id + '">' +
                $('<div>').text(customer.customer_name).html() +
                '</option>';
        });
    }

    $("#customerId").html(customerOptions);

}).fail(function () {
    alert("Unable to load customers. Please try again.");
});

});
    
$("#addMoreButton").click(function () {
    var row = $(".product-box").html();
    $(".product-box-extra").append(row);
    $(".product-box-extra .remove-row").last().removeClass('hideit');
    $(".product-box-extra .product-price").last().val('0.0');
    $(".product-box-extra .product-qty").last().val('1');
    $(".product-box-extra .product-total").last().val('0.0');
});

$(document).on("click", ".remove-row", function (){
    $(this).closest('.row').remove();
    calculateValue();
});

$(document).on("change", ".cart-product", function (){
    var product_id = $(this).val();
    var price = productPrices[product_id];

    $(this).closest('.row').find('#product_price').val(price);
    calculateValue();
});

$(document).on("change", ".product-qty", function (e){
    calculateValue();
});

$("#saveOrder").on("click", function (e) {
    e.preventDefault();

    var customerId = $("#customerId").val();

    if (!customerId) {
        alert("Please select a customer.");
        return;
    }

    var paymentMethod = $("#paymentMethod").val();

    if (!["Cash", "UPI", "Card"].includes(paymentMethod)) {
        alert("Please select a valid payment method.");
        return;
    }

    var requestPayload = {
        customer_id: customerId,
        payment_method: paymentMethod,
        grand_total: 0,
        order_details: []
    };

    var isValid = true;

    $("#itemsInOrder .row").each(function () {
        var productId = $(this).find(".cart-product").val();
        var quantity = $(this).find(".product-qty").val();
        var itemTotal = $(this).find(".product-total").val();

        if (!productId || !quantity || Number(quantity) <= 0) {
            isValid = false;
            return false;
        }

        requestPayload.order_details.push({
            product_id: productId,
            quantity: quantity,
            total_price: itemTotal
        });
    });

    if (!isValid || requestPayload.order_details.length === 0) {
        alert("Please select a product and enter a valid quantity.");
        return;
    }

    requestPayload.grand_total = $("#product_grand_total").val();

    $.ajax({
        method: "POST",
        url: orderSaveApiUrl,
        data: {
            data: JSON.stringify(requestPayload)
        }
    })
    .done(function (response) {
        alert("Order saved successfully!");
        window.open("/receipt/" + response.order_id, "_blank");
        window.location.reload();
    })
    .fail(function (xhr) {
        console.error("Order save error:", xhr.responseText);

        var message = xhr.responseJSON && xhr.responseJSON.error
            ? xhr.responseJSON.error
            : "Failed to save order. Please try again.";

        alert(message);
    });
});


