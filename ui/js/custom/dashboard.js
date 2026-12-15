$(function () {

    // Load store-level sales KPIs and daily trend from the Sales Reports API.
    var dashboardSalesChart = null;

    $.getJSON("/api/reports/sales")
        .done(function(response) {
            if (!response || !response.success || !response.report) {
                console.error("Dashboard sales report could not be loaded.");
                return;
            }

            var report = response.report;

            function dashboardCurrency(value) {
                return "\u20B9" + Number(value || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                });
            }

            $("#totalSales").text(dashboardCurrency(report.total_sales));
            $("#totalOrders").text(
                Number(report.total_orders || 0).toLocaleString("en-IN")
            );
            $("#ordersCompleted").text(Number(report.completed_orders || 0).toLocaleString("en-IN"));
$("#ordersCancelled").text(Number(report.cancelled_orders || 0).toLocaleString("en-IN"));
$("#ordersPending").text(Number(report.pending_orders || 0).toLocaleString("en-IN"));

            $("#averageOrderValue").text(
                dashboardCurrency(report.average_order_value)
            );

            var dailyRows = report.daily_sales || [];
            var canvas = document.getElementById("dashboardSalesChart");

            if (!canvas) return;

            if (dashboardSalesChart) {
                dashboardSalesChart.destroy();
            }

            dashboardSalesChart = new Chart(canvas, {
                type: "line",
                data: {
                    labels: dailyRows.map(function(item) {
                        return item.date;
                    }),
                    datasets: [{
                        label: "Daily Sales",
                        data: dailyRows.map(function(item) {
                            return Number(item.sales || 0);
                        }),
                        borderColor: "#2563EB",
                        backgroundColor: "rgba(37, 99, 235, 0.15)",
                        fill: true,
                        tension: 0.35,
                        pointRadius: 3,
                        pointHoverRadius: 5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: {
                        intersect: false,
                        mode: "index"
                    },
                    plugins: {
                        legend: {
                            display: false
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                callback: function(value) {
                                    return "\u20B9" + Number(value).toLocaleString("en-IN");
                                }
                            }
                        }
                    }
                }
            });
        })
        .fail(function(xhr) {
            console.error("Dashboard sales report error:", xhr);
        });



    // Load real inventory data
    fetch("/api/inventory", {
        method: "GET",
        credentials: "same-origin"
    })
    .then(response => {
        if (!response.ok) {
            throw new Error("Unable to fetch inventory.");
        }
        return response.json();
    })
    .then(data => {
        if (!data.success) {
            throw new Error(data.message || "Unable to load inventory.");
        }

        var rows = "";

        data.inventory.forEach(function(item) {
            var statusClass = "status-good";

            if (item.status === "Out of Stock") {
                statusClass = "status-reorder";
            } else if (item.status === "Low Stock") {
                statusClass = "status-low";
            }

            rows += '<tr>' +
                '<td><strong>' + escapeDashboardHTML(item.name) + '</strong></td>' +
                '<td>' + escapeDashboardHTML(item.uom_name) + '</td>' +
                '<td>' + Number(item.current_stock).toFixed(3) + '</td>' +
                '<td>' + Number(item.minimum_stock).toFixed(3) + '</td>' +
                '<td><span class="stock-status ' + statusClass + '">' +
                    escapeDashboardHTML(item.status) + '</span></td>' +
                '<td>' + escapeDashboardHTML(item.updated_at || "N/A") + '</td>' +
                '</tr>';
        });

        if (!rows) {
            rows = '<tr><td colspan="6" class="text-center">No products found.</td></tr>';
        }

        $("#stockTableBody").html(rows);
    })
    .catch(error => {
        console.error("Dashboard inventory error:", error);
        $("#stockTableBody").html(
            '<tr><td colspan="6" class="text-center">Unable to load inventory.</td></tr>'
        );
    });

    function escapeDashboardHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function(character) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[character];
        });
    }
    // Search Current Stock table
    $("#stockSearch").on("input", function() {
        var searchText = $(this).val().toLowerCase();

        $("#stockTableBody tr").each(function() {
            var rowText = $(this).text().toLowerCase();
            $(this).toggle(rowText.indexOf(searchText) !== -1);
        });
    });

});
