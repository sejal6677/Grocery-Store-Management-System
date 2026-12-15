$(document).ready(function () {

    var salesReport = null;
    var salesOrders = [];
    var dailySalesChart = null;
    var monthlySalesChart = null;
    var bestSellingChart = null;
    var paymentBreakdownChart = null;

    var salesOverviewChart = null;
    var currentSalesPeriod = "daily";

    function renderSalesOverview(period) {
        if (!salesReport) return;

        currentSalesPeriod = period;

        var rows = [];
        var labelKey = "";
        var chartType = "bar";
        var title = "";

        if (period === "daily") {
            rows = salesReport.daily_sales || [];
            labelKey = "date";
            chartType = "line";
            title = "Daily Sales";
        } else if (period === "monthly") {
            rows = salesReport.monthly_sales || [];
            labelKey = "month";
            title = "Monthly Sales";
        } else {
            rows = salesReport.yearly_sales || [];
            labelKey = "year";
            title = "Yearly Sales";
        }

        $("#salesOverviewBody").html(
            rows.length === 0
                ? '<tr><td colspan="3">No sales data available.</td></tr>'
                : rows.map(function (item) {
                    return "<tr>" +
                        "<td>" + escapeHtml(item[labelKey]) + "</td>" +
                        "<td>" + Number(item.orders || 0) + "</td>" +
                        "<td>" + formatCurrency(item.sales) + "</td>" +
                        "</tr>";
                }).join("")
        );

        if (salesOverviewChart) {
            salesOverviewChart.destroy();
        }

        salesOverviewChart = new Chart(
            document.getElementById("salesOverviewChart"),
            {
                type: chartType,
                data: {
                    labels: rows.map(function (item) {
                        return item[labelKey];
                    }),
                    datasets: [{
                        label: title,
                        data: rows.map(function (item) {
                            return Number(item.sales || 0);
                        }),
                        borderColor: "#2563EB",
                        backgroundColor: chartType === "line"
                            ? "rgba(37, 99, 235, 0.15)"
                            : "#2563EB",
                        fill: chartType === "line",
                        tension: 0.35,
                        borderRadius: chartType === "bar" ? 5 : 0
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                callback: function (value) {
                                    return "\u20B9" + Number(value).toLocaleString("en-IN");
                                }
                            }
                        }
                    }
                }
            }
        );
    }
    function renderDailySalesChart(rows) {
        if (dailySalesChart) dailySalesChart.destroy();

        dailySalesChart = new Chart(
            document.getElementById("dailySalesChart"),
            {
                type: "line",
                data: {
                    labels: rows.map(function (item) { return item.date; }),
                    datasets: [{
                        label: "Daily Sales",
                        data: rows.map(function (item) {
                            return Number(item.sales || 0);
                        }),
                        borderColor: "#2563EB",
                        backgroundColor: "rgba(37, 99, 235, 0.15)",
                        fill: true,
                        tension: 0.35,
                        pointRadius: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                callback: function (value) {
                                    return "\u20B9" + Number(value).toLocaleString("en-IN");
                                }
                            }
                        }
                    }
                }
            }
        );
    }

    function renderMonthlySalesChart(rows) {
        if (monthlySalesChart) monthlySalesChart.destroy();

        monthlySalesChart = new Chart(
            document.getElementById("monthlySalesChart"),
            {
                type: "bar",
                data: {
                    labels: rows.map(function (item) { return item.month; }),
                    datasets: [{
                        label: "Monthly Sales",
                        data: rows.map(function (item) {
                            return Number(item.sales || 0);
                        }),
                        backgroundColor: "#2563EB",
                        borderRadius: 5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                callback: function (value) {
                                    return "\u20B9" + Number(value).toLocaleString("en-IN");
                                }
                            }
                        }
                    }
                }
            }
        );
    }

    function renderBestSellingChart(rows) {
        if (bestSellingChart) bestSellingChart.destroy();

        bestSellingChart = new Chart(
            document.getElementById("bestSellingChart"),
            {
                type: "bar",
                data: {
                    labels: rows.map(function (item) {
                        return item.product_name;
                    }),
                    datasets: [{
                        label: "Quantity Sold",
                        data: rows.map(function (item) {
                            return Number(item.quantity_sold || 0);
                        }),
                        backgroundColor: "#06B6D4",
                        borderRadius: 5
                    }]
                },
                options: {
                    indexAxis: "y",
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        x: {
                            beginAtZero: true
                        }
                    }
                }
            }
        );
    }

    function renderPaymentBreakdownChart(rows) {
        if (paymentBreakdownChart) paymentBreakdownChart.destroy();

        paymentBreakdownChart = new Chart(
            document.getElementById("paymentBreakdownChart"),
            {
                type: "doughnut",
                data: {
                    labels: rows.map(function (item) {
                        return item.payment_method || "Other";
                    }),
                    datasets: [{
                        data: rows.map(function (item) {
                            return Number(item.sales || 0);
                        }),
                        backgroundColor: [
                            "#2563EB",
                            "#10B981",
                            "#06B6D4",
                            "#F59E0B",
                            "#EF4444"
                        ],
                        borderWidth: 2,
                        borderColor: "#ffffff"
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: "bottom"
                        }
                    }
                }
            }
        );
    }

    function formatCurrency(value) {
        return "\u20B9" + Number(value || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function escapeHtml(value) {
        return $("<div>").text(value == null ? "" : String(value)).html();
    }

    function showEmptyRow(selector, columns, message) {
        $(selector).html(
            '<tr><td colspan="' + columns + '">' +
            escapeHtml(message) +
            '</td></tr>'
        );
    }

    function loadSalesReport() {
        $("#reportStatus").text("Loading sales report...");

        $.getJSON("/api/reports/sales")
            .done(function (response) {

                if (!response.success || !response.report) {
                    $("#reportStatus").text(
                        response.message || "Unable to load sales report."
                    );
                    return;
                }

                salesReport = response.report;

                $("#totalSales").text(
                    formatCurrency(salesReport.total_sales)
                );

                $("#totalOrders").text(
                    Number(salesReport.total_orders || 0).toLocaleString("en-IN")
                );

                $("#averageOrderValue").text(
                    formatCurrency(salesReport.average_order_value)
                );
                // Render selected sales period
                renderSalesOverview(currentSalesPeriod);

                // Best-selling products
                var products = salesReport.best_selling_products || [];

                if (products.length === 0) {
                    showEmptyRow("#bestSellingBody", 3, "No product sales recorded.");
                } else {
                    $("#bestSellingBody").html(products.map(function (item) {
                        return "<tr>" +
                            "<td>" + escapeHtml(item.product_name) + "</td>" +
                            "<td>" + Number(item.quantity_sold || 0).toLocaleString("en-IN") + "</td>" +
                            "<td>" + formatCurrency(item.sales) + "</td>" +
                            "</tr>";
                    }).join(""));
                }

                // Payment method breakdown
                var payments = salesReport.payment_breakdown || [];

                // Render all four sales charts
                
                
                renderBestSellingChart(products);
                renderPaymentBreakdownChart(payments);

                if (payments.length === 0) {
                    showEmptyRow("#paymentBreakdownBody", 3, "No payment transactions recorded.");
                } else {
                    $("#paymentBreakdownBody").html(payments.map(function (item) {
                        return "<tr>" +
                            "<td>" + escapeHtml(item.payment_method || "Other") + "</td>" +
                            "<td>" + Number(item.orders || 0) + "</td>" +
                            "<td>" + formatCurrency(item.sales) + "</td>" +
                            "</tr>";
                    }).join(""));
                }

                $("#reportStatus").text("Sales report updated successfully.");
            })
            .fail(function (xhr) {
                console.error("Sales report error:", xhr.responseText);
                $("#reportStatus").text(
                    xhr.status === 401
                        ? "Please login to view sales reports."
                        : "Unable to load sales report. Please refresh."
                );
            });
    }

    function loadSalesOrders() {
        return $.ajax({
            url: "/getAllOrders",
            method: "GET",
            dataType: "json"
        }).done(function (response) {
            salesOrders = Array.isArray(response) ? response : [];
        }).fail(function (xhr) {
            console.error("Sales order export data error:", xhr.responseText);
            salesOrders = [];
        });
    }

    function formatTransactionDate(value) {
        if (!value) {
            return "";
        }

        var date = new Date(value);

        if (isNaN(date.getTime())) {
            return String(value);
        }

        var day = String(date.getDate()).padStart(2, "0");
        var months = [
            "Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
        ];

        var month = months[date.getMonth()];
        var year = date.getFullYear();

        var hours = String(date.getHours()).padStart(2, "0");
        var minutes = String(date.getMinutes()).padStart(2, "0");
        var seconds = String(date.getSeconds()).padStart(2, "0");

        return day + "-" + month + "-" + year + " " +
            hours + ":" + minutes + ":" + seconds;
    }

    function csvValue(value) {
        var text = value == null ? "" : String(value);
        return '"' + text.replace(/"/g, '""') + '"';
    }

    function exportSalesCsv() {

        if (!salesOrders.length) {
            alert("There are no sales transactions available to export.");
            return;
        }

        var rows = [[
            "Order ID",
            "Transaction Date",
            "Customer",
            "Product",
            "Quantity",
            "Item Total",
            "Order Total"
        ]];

        salesOrders.forEach(function (order) {

            var details = order.order_details || [];

            if (details.length === 0) {
                rows.push([
                    order.order_id,
                    formatTransactionDate(order.datetime),
                    order.customer_name,
                    "",
                    "",
                    "",
                    order.total
                ]);
                return;
            }

            details.forEach(function (item) {
                rows.push([
                    order.order_id,
                    formatTransactionDate(order.datetime),
                    order.customer_name,
                    item.product_name || item.name || "",
                    item.quantity || "",
                    item.total_price || item.total || "",
                    order.total
                ]);
            });
        });

        var csv = rows.map(function (row) {
            return row.map(csvValue).join(",");
        }).join("\r\n");

        var blob = new Blob(["\uFEFF" + csv], {
            type: "text/csv;charset=utf-8;"
        });

        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");

        link.href = url;
        link.download = "FreshMart_Sales_Report_" +
            new Date().toISOString().slice(0, 10) + ".csv";

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        URL.revokeObjectURL(url);
    }

    $(".sales-period-btn").on("click", function () {
        var period = $(this).data("period");

        $(".sales-period-btn")
            .removeClass("btn-success active")
            .addClass("btn-default");

        $(this)
            .removeClass("btn-default")
            .addClass("btn-success active");

        renderSalesOverview(period);
    });
    $("#refreshSalesReport").on("click", function () {
        loadSalesReport();
        loadSalesOrders();
    });

    $("#exportSalesCsv").on("click", function () {
        loadSalesOrders().done(function () {
            exportSalesCsv();
        });
    });

    loadSalesReport();
    loadSalesOrders();

});


