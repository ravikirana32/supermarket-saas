import {Platform} from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
const DEVICE_KEY='sm.push.device';
export async function registerForCustomerPush(){
 if(!Device.isDevice)throw new Error('Push notifications require a physical device.');
 if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('orders',{name:'Order updates',importance:Notifications.AndroidImportance.HIGH});
 const current=await Notifications.getPermissionsAsync();let status=current.status;
 if(status!=='granted')status=(await Notifications.requestPermissionsAsync()).status;
 if(status!=='granted')throw new Error('Notification permission was not granted.');
 const token=(await Notifications.getExpoPushTokenAsync()).data;
 let deviceId=await SecureStore.getItemAsync(DEVICE_KEY);
 if(!deviceId){deviceId='xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&0x3|0x8)).toString(16)});await SecureStore.setItemAsync(DEVICE_KEY,deviceId);}
 return {deviceId,platform:Platform.OS==='ios'?'ios' as const:'android' as const,expoPushToken:token};
}
