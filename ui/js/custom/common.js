// Define your api here
var productListApiUrl = 'http://127.0.0.1:5000/getProducts';
var uomListApiUrl = 'http://127.0.0.1:5000/getUOM';
var productSaveApiUrl = 'http://127.0.0.1:5000/insertProduct';
var productDeleteApiUrl = 'http://127.0.0.1:5000/deleteProduct';
var orderListApiUrl = 'http://127.0.0.1:5000/getAllOrders';
var orderSaveApiUrl = 'http://127.0.0.1:5000/insertOrder';
var productUpdateApiUrl = 'http://127.0.0.1:5000/updateProduct';
var orderDetailsApiUrl = 'http://127.0.0.1:5000/orderDetails'
// For product drop in order
var productsApiUrl = 'https://fakestoreapi.com/products';

function callApi(method, url, data) {
    $.ajax({
        method: method,
        url: url,
        data: data
    })
    .done(function(msg) {
        alert("Order saved successfully!");
        window.location.reload();
    })
    .fail(function(xhr) {
        console.error("API Error:", xhr.responseText);
        alert("Failed to save order. Check the browser console.");
    });
}

function calculateValue() {
    var total = 0;
    $(".product-item").each(function( index ) {
        var qty = parseFloat($(this).find('.product-qty').val());
        var price = parseFloat($(this).find('#product_price').val());
        price = price*qty;
        $(this).find('#item_total').val(price.toFixed(2));
        total += price;
    });
    $("#product_grand_total").val(total.toFixed(2));
}

function orderParser(order) {
    return {
        id : order.id,
        date : order.employee_name,
        orderNo : order.employee_name,
        customerName : order.employee_name,
        cost : parseInt(order.employee_salary)
    }
}

function productParser(product) {
    return {
        id : product.id,
        name : product.employee_name,
        unit : product.employee_name,
        price : product.employee_name
    }
}

function productDropParser(product) {
    return {
        id : product.id,
        name : product.title
    }
}

// Load logged-in user's profile details
$(document).ready(function () {

    $.ajax({
        url: "/api/check-auth",
        type: "GET",
        dataType: "json",

        success: function (response) {

            if (response.authenticated && response.user) {

                $("#profile-name").text(response.user.name || "User");

                $("#profile-email").text(response.user.email || "");

                $("#user-profile").show();

// Show User Management button only for Admin
if (response.user.role === "admin") {
    $("#userManagementButton").show();
}
            }
        },

        error: function (xhr) {
            console.error("Unable to load user profile:", xhr.responseText);
        }
    });

});
// Show page immediately; load sidebar independently.
window.appPageLoaded = true;
window.appSidebarLoaded = false;

$("body").addClass("page-ready");

window.showAppPageWhenReady = function () {
    $("body").addClass("page-ready");
};

// ===== FreshMart Shared Sidebar =====
$(document).ready(function () {

    $.get("/sidebar.html", function (sidebarHtml) {

        if ($("#sidebar-container").length) {
    $("#sidebar-container").replaceWith(sidebarHtml);
} else {
    $(".container").first().prepend(sidebarHtml);
}
        $("body").addClass("has-app-sidebar");
        window.appSidebarLoaded = true;
        window.showAppPageWhenReady();

        var currentPath = window.location.pathname;

        var pageMap = {
            "/dashboard": "dashboard",
            "/": "dashboard",
            "/manage-product.html": "products",
            "/order.html": "order",
            "/order-history": "history",
            "/inventory": "inventory",
            "/customers": "customers",
            "/suppliers": "suppliers",
            "/purchase-orders": "purchase-orders",
            "/user-management": "users",
            "/reports": "reports"
        };

        var currentPage = pageMap[currentPath];

        if (currentPage) {
            $('.sidebar-nav a[data-page="' + currentPage + '"]').addClass("active");
        }

        $.getJSON("/api/check-auth", function (response) {
            if (response.authenticated && response.user && response.user.role === "admin") {
                $("#sidebarUserManagement").show();
                $("#sidebarSuppliers").show();
                $("#sidebarPurchaseOrders").show();
            }
        });

        $(".show-sidebar").on("click", function () {
            $("#app-sidebar").toggleClass("sidebar-open");
        });

        $("#sidebarLogout").on("click", function () {
            $.ajax({
                url: "/api/logout",
                type: "POST",
                success: function () {
                    window.location.href = "/login";
                },
                error: function () {
                    alert("Unable to logout. Please try again.");
                }
            });
        });

    }).fail(function () {
        console.error("Unable to load shared sidebar.");
    });

});




