document.addEventListener("DOMContentLoaded", function () {

    const form = document.getElementById("changePasswordForm");
    const message = document.getElementById("passwordMessage");

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const currentPassword =
            document.getElementById("currentPassword").value;

        const newPassword =
            document.getElementById("newPassword").value;

        const confirmPassword =
            document.getElementById("confirmPassword").value;

        message.textContent = "";
        message.className = "mb-3";

        if (newPassword.length < 8) {
            message.textContent =
                "New password must be at least 8 characters long.";
            message.classList.add("text-danger");
            return;
        }

        if (newPassword !== confirmPassword) {
            message.textContent =
                "New password and confirmation do not match.";
            message.classList.add("text-danger");
            return;
        }

        try {
            const response = await fetch("/api/change-password", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "same-origin",
                body: JSON.stringify({
                    current_password: currentPassword,
                    new_password: newPassword,
                    confirm_password: confirmPassword
                })
            });

            const result = await response.json();

            message.textContent = result.message ||
                "Something went wrong. Please try again.";

            if (response.ok && result.success) {
                message.classList.add("text-success");
                form.reset();
            } else {
                message.classList.add("text-danger");
            }

        } catch (error) {
            console.error("Change Password Error:", error);

            message.textContent =
                "Unable to connect to the server. Please try again.";

            message.classList.add("text-danger");
        }
    });

});
