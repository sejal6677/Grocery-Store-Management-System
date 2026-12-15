
$(document).ready(function () {

    let editingUserId = null;

    const passwordFields = $("#password").closest(".form-group")
        .add($("#confirm_password").closest(".form-group"));

    // Reset modal for creating a new user
    function resetCreateForm() {
        editingUserId = null;

        $("#userForm")[0].reset();

        $("#userModal .modal-title").text("Create New User");
        $("#saveUser").text("Create User");

        passwordFields.show();

        $("#password").prop("required", true);
        $("#confirm_password").prop("required", true);

        $("#formMessage").empty();
    }

    // Load all registered users
    function loadUsers() {

        $.ajax({
            url: "/api/users",
            type: "GET",
            dataType: "json",

            success: function (response) {

                const tbody = $("#usersTableBody");
                tbody.empty();

                if (!response.users || response.users.length === 0) {
                    tbody.append(
                        '<tr><td colspan="6">No users found.</td></tr>'
                    );
                    return;
                }

                response.users.forEach(function (user) {

                    const row = $("<tr>");

                    row.append($("<td>").text(user.id));
                    row.append($("<td>").text(user.full_name));
                    row.append($("<td>").text(user.email));
                    row.append($("<td>").text(user.role.toUpperCase()));

                    row.append(
                        $("<td>").text(
                            user.created_at
                                ? new Date(user.created_at).toLocaleString()
                                : "-"
                        )
                    );

                    const actionCell = $("<td>");

                    
// Protect Admin accounts from editing and deleting
if (user.role !== "admin") {

    const editButton = $("<button>")
        .attr("type", "button")
        .addClass("btn btn-sm btn-primary edit-user")
        .text("Edit")
        .data("user", user);

    const deleteButton = $("<button>")
        .attr("type", "button")
        .addClass("btn btn-sm btn-danger delete-user")
        .text("Delete")
        .data("user", user)
        .css("margin-left", "5px");

    actionCell.append(editButton);
    actionCell.append(deleteButton);

} else {
    actionCell.text("-");
}
                    row.append(actionCell);
                    tbody.append(row);

                });

            },

            error: function (xhr) {

                $("#usersTableBody").html(
                    '<tr><td colspan="6">Unable to load users.</td></tr>'
                );

                console.error("User loading error:", xhr.responseText);
            }
        });
    }

    // Prepare form when Add New User is clicked
    $('[data-target="#userModal"]').on("click", function () {
        resetCreateForm();
    });

    // Open modal for editing an existing user
    $("#usersTableBody").on("click", ".edit-user", function () {

        const user = $(this).data("user");

        editingUserId = user.id;

        $("#userForm")[0].reset();

        $("#full_name").val(user.full_name);
        $("#email").val(user.email);
        $("#role").val(user.role);

        passwordFields.hide();

        $("#password").prop("required", false);
        $("#confirm_password").prop("required", false);

        $("#userModal .modal-title").text("Edit User");
        $("#saveUser").text("Update User");

        $("#formMessage").empty();

        $("#userModal").modal("show");
    });


// Delete user after confirmation
$("#usersTableBody").on("click", ".delete-user", function () {

    const user = $(this).data("user");

    const confirmDelete = confirm(
        "Are you sure you want to delete this user?\n\n" +
        "Name: " + user.full_name + "\n" +
        "Email: " + user.email + "\n" +
        "Role: " + user.role.toUpperCase() +
        "\n\nThis action cannot be undone."
    );

    if (!confirmDelete) {
        return;
    }

    $.ajax({
        url: "/api/users/" + user.id,
        type: "DELETE",
        dataType: "json",

        success: function (response) {
            alert(response.message);
            loadUsers();
        },

        error: function (xhr) {

            const errorMessage =
                xhr.responseJSON && xhr.responseJSON.message
                    ? xhr.responseJSON.message
                    : "Unable to delete user.";

            alert(errorMessage);

            console.error("User deletion error:", xhr.responseText);
        }
    });

});


    // Create or update user
    $("#saveUser").on("click", function () {

        const full_name = $("#full_name").val().trim();
        const email = $("#email").val().trim();
        const role = $("#role").val();

        const password = $("#password").val();
        const confirm_password = $("#confirm_password").val();

        const message = $("#formMessage");

        message.empty();

        if (!full_name || !email || !role) {
            message.html(
                '<span class="text-danger">Please fill all required fields.</span>'
            );
            return;
        }

        // Update existing user
        if (editingUserId !== null) {

            $.ajax({
                url: "/api/users/" + editingUserId,
                type: "PUT",
                contentType: "application/json",

                data: JSON.stringify({
                    full_name: full_name,
                    email: email,
                    role: role
                }),

                success: function (response) {

                    message.html(
                        '<span class="text-success">' +
                        response.message +
                        '</span>'
                    );

                    loadUsers();

                    setTimeout(function () {
                        $("#userModal").modal("hide");
                    }, 1000);
                },

                error: function (xhr) {

                    const errorMessage =
                        xhr.responseJSON && xhr.responseJSON.message
                            ? xhr.responseJSON.message
                            : "Unable to update user.";

                    message.html(
                        '<span class="text-danger">' +
                        errorMessage +
                        '</span>'
                    );

                    console.error("User update error:", xhr.responseText);
                }
            });

            return;
        }

        // Create new user
        if (!password || !confirm_password) {
            message.html(
                '<span class="text-danger">Please enter and confirm the password.</span>'
            );
            return;
        }

        if (password.length < 8) {
            message.html(
                '<span class="text-danger">Password must contain at least 8 characters.</span>'
            );
            return;
        }

        if (password !== confirm_password) {
            message.html(
                '<span class="text-danger">Passwords do not match.</span>'
            );
            return;
        }

        $.ajax({
            url: "/api/register",
            type: "POST",
            contentType: "application/json",

            data: JSON.stringify({
                full_name: full_name,
                email: email,
                role: role,
                password: password
            }),

            success: function (response) {

                message.html(
                    '<span class="text-success">' +
                    response.message +
                    '</span>'
                );

                $("#userForm")[0].reset();

                loadUsers();

                setTimeout(function () {
                    $("#userModal").modal("hide");
                }, 1000);
            },

            error: function (xhr) {

                const errorMessage =
                    xhr.responseJSON && xhr.responseJSON.message
                        ? xhr.responseJSON.message
                        : "Unable to create user.";

                message.html(
                    '<span class="text-danger">' +
                    errorMessage +
                    '</span>'
                );

                console.error("User creation error:", xhr.responseText);
            }
        });
    });

    // Reset form when modal closes
    $("#userModal").on("hidden.bs.modal", function () {
        resetCreateForm();
    });

    // Load users when page opens
    loadUsers();

});
