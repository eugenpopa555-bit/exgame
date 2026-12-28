/** User-click-only registration; the messaging worker has its own scope, preserving offline caches. */
export async function calendarPush():Promise<{status:'registered';token:string}|{status:'not-configured'|'unsupported'|'open-in-new-tab'|'denied'|'android-config'}> {
 if(navigator.userAgent.includes('EXAIApp'))return {status:'android-config'};
 if(window.top!==window.self)return {status:'open-in-new-tab'};
 const appId=import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID'];
 const vapid=import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY'];
 const config={apiKey:import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY'],projectId:import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID'],appId,messagingSenderId:appId?.split(':')[1]??''};
 if(!config.apiKey||!config.projectId||!config.appId||!config.messagingSenderId||!vapid)return {status:'not-configured'};
 const {isSupported,getMessaging,getToken}=await import('firebase/messaging');
 if(!('Notification'in window)||!await isSupported())return {status:'unsupported'};
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();if(permission!=='granted')return {status:'denied'};
 const {initializeApp,getApps}=await import('firebase/app');
 const reg=await navigator.serviceWorker.register(`/firebase-exai-messaging-sw.js?${new URLSearchParams(config)}`,{scope:'/exai-push/'});
 const app=getApps().find(a=>a.name==='exai-calendar')??initializeApp(config,'exai-calendar');
 const token=await getToken(getMessaging(app),{vapidKey:vapid,serviceWorkerRegistration:reg});
 return token?{status:'registered',token}:{status:'denied'};
}
