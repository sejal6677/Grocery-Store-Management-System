document.getElementById("registerForm").addEventListener("submit",
async function(e) {

    e.preventDefault();

    const full_name = document.getElementById("full_name").value.trim();
    const store_name = document.getElementById("store_name").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("reg_password").value;
    const confirm_password =
        document.getElementById("confirm_password").value;

    const message = document.getElementById("message");

    if (password !== confirm_password) {
        message.innerHTML =
            '<span class="text-danger">Passwords do not match</span>';
        return;
    }

    try {
        const response = await fetch("/api/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify({
                full_name,
                store_name,
                email,
                password
            })
        });

        const result = await response.json();

        if (result.success) {
            message.innerHTML =
                '<span class="text-success">Store registered successfully! You can now login.</span>';

            setTimeout(() => {
                window.location.href = "/login";
            }, 1500);
        } else {
            message.innerHTML =
                `<span class="text-danger">${result.message}</span>`;
        }

    } catch (error) {
        message.innerHTML =
            '<span class="text-danger">Server connection failed</span>';
    }
});
