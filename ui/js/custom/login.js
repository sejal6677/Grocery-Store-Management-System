document.getElementById("loginForm").addEventListener("submit",
async function(e) {

    e.preventDefault();

    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;
    const message = document.getElementById("message");

    const loginData = JSON.stringify({
        email: username,
        password: password
    });

    try {

        const response = await fetch("/api/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: loginData
        });

        const result = await response.json();

        if (result.success) {

            message.innerHTML =
                '<span class="text-success">Login successful!</span>';

            window.location.href = "/dashboard";

        } else {

            message.innerHTML =
                `<span class="text-danger">${result.message}</span>`;
        }

    } catch (error) {

        message.innerHTML =
            '<span class="text-danger">Server connection failed</span>';

    }

});