$(function () {

    function formatOrderDate(value) {
        if (!value) return "N/A";

        var date = new Date(String(value).replace(" ", "T"));

        if (isNaN(date.getTime())) return String(value);

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });
    }

    function formatOrderCurrency(value) {
        return "\u20B9" + Number(value || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function addCell(row, value) {
        $("<td>").text(value).appendTo(row);
    }

    $.getJSON(orderListApiUrl)
        .done(function (response) {
            var tbody = $("#orderHistoryBody");
            tbody.empty();

            if (!Array.isArray(response) || response.length === 0) {
                tbody.append(
                    $("<tr>").append(
                        $("<td>", {
                            colspan: 6,
                            class: "text-center"
                        }).text("No orders found.")
                    )
                );
                return;
            }

            response.forEach(function (order) {
                var row = $("<tr>");

                addCell(row, formatOrderDate(order.datetime));
                addCell(row, order.order_id);
                addCell(
                    row,
                    order.customer_name && String(order.customer_name).trim()
                        ? String(order.customer_name).trim()
                        : "Guest"
                );
                addCell(row, formatOrderCurrency(order.total));
                addCell(row, order.order_status || "Pending");

                var actionCell = $("<td>");
                $("<button>", {
                    type: "button",
                    class: "btn btn-xs btn-primary view-order-details",
                    text: "View Details"
                })
                .attr("data-order-id", order.order_id)
                .appendTo(actionCell);

                row.append(actionCell);
                tbody.append(row);
            });
        })
        .fail(function (xhr) {
            console.error("Order History loading error:", xhr);

            $("#orderHistoryBody").empty().append(
                $("<tr>").append(
                    $("<td>", {
                        colspan: 6,
                        class: "text-center"
                    }).text("Unable to load orders. Please refresh the page.")
                )
            );
        });

    $("#orderHistoryTable").on(
        "click",
        ".view-order-details",
        function () {
            var orderId = $(this).attr("data-order-id");

            if (!orderId) return;

            localStorage.setItem("orderId", orderId);
            window.location.href = "/order_details.html";
        }
    );

});
