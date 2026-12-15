import { login, getToken } from "./api.js";

const form = document.querySelector("#login-form");
const submit = document.querySelector("#login-submit");
const statusLine = document.querySelector("#login-status");

function showStatus(message, isError = false) {
  statusLine.textContent = message;
  statusLine.classList.toggle("error", isError);
}

// Already holding a token? Go straight to the admin page, which checks it.
// If it has expired, the admin page sends us back here without it.
if (getToken()) window.location.replace("admin.html");

// The other pages add ?reason=... when they send us here.
const reasons = {
  expired: "Your session has ended. Please log in again.",
  logged_out: "You have logged out.",
};
const reason = new URLSearchParams(window.location.search).get("reason");
if (reasons[reason]) showStatus(reasons[reason]);

form.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the browser from sending the form itself
  submit.disabled = true;
  showStatus("Logging in...");
  try {
    await login(form.elements.username.value, form.elements.password.value);
    // replace(), not href: the Back button then skips the login page.
    window.location.replace("admin.html");
  } catch (error) {
    // Wrong username or password: the backend's 401 message.
    showStatus(error.message, true);
    form.elements.password.value = "";
    form.elements.password.focus();
    submit.disabled = false;
  }
});
