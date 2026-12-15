self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};

  event.waitUntil(
    self.registration.showNotification(
      data.title || "New Message",
      {
        body: data.body || "You received a message",
        icon: "/favicon.ico",
      }
    )
  );
});