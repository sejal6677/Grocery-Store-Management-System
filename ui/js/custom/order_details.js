var orderId = parseInt(localStorage.getItem('orderId'));

$(function () {
    // Load order details
    $.get(orderDetailsApiUrl, function (response) {
        if (response) {
            var table = '';
            var totalCost = 0;
            var currentStatus = null;

            $.each(response, function(index, order) {
                if (parseInt(order.order_id) === orderId) {
                    totalCost += parseFloat(order.total_price) || 0;
                    currentStatus = order.order_status;

                    table += '<tr>' +
                        '<td>' + order.product_name + '</td>' +
                        '<td>' + order.quantity + '</td>' +
                        '<td>' + (parseFloat(order.price_per_unit) || 0).toFixed(2) + ' Rs</td>' +
                        '<td>' + (parseFloat(order.total_price) || 0).toFixed(2) + ' Rs</td></tr>';
                }
            });

            table += '<tr><td colspan="3" style="text-align: end"><b>Total</b></td><td><b>' +
                totalCost.toFixed(2) + ' Rs</b></td></tr>';

            $("table").find('tbody').empty().html(table);

            if (currentStatus) {
                $("#orderStatus").val(currentStatus);
            } else {
                $("#orderStatusMessage")
                    .text("Order details not found.")
                    .css("color", "red");
                $("#updateOrderStatus").prop("disabled", true);
            }
        }
    });

    // Update order status
    $("#updateOrderStatus").on("click", function () {
        var selectedStatus = $("#orderStatus").val();

        $("#orderStatusMessage")
            .text("Updating...")
            .css("color", "inherit");

        $.ajax({
            url: "/api/orders/" + orderId + "/status",
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                status: selectedStatus
            }),
            success: function (response) {
                $("#orderStatusMessage")
                    .text(response.message)
                    .css("color", "green");
            },
            error: function (xhr) {
                var message = "Unable to update order status.";

                if (xhr.responseJSON && xhr.responseJSON.message) {
                    message = xhr.responseJSON.message;
                }

                $("#orderStatusMessage")
                    .text(message)
                    .css("color", "red");
            }
        });
    });
});
