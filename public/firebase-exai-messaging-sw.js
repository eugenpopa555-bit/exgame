// No private contents in notifications; opening them always requires the EX AI account.
self.addEventListener('notificationclick', event => {
 event.notification.close();
 event.stopImmediatePropagation();
 event.waitUntil(clients.openWindow('/exai/calendar'));
});
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');
firebase.initializeApp(Object.fromEntries(new URL(self.location).searchParams));
firebase.messaging();
