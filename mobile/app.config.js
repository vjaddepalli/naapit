module.exports={expo:{name:'NaapIt',slug:'naapit',version:'0.3.0',orientation:'portrait',scheme:'naapit',userInterfaceStyle:'light',
  android:{package:'in.naapit.app',allowBackup:false,blockedPermissions:['android.permission.RECORD_AUDIO']},
  plugins:['expo-secure-store',['expo-build-properties',{android:{usesCleartextTraffic:process.env.NAAPIT_LOCAL_HTTP==='true'}}]],
  extra:{apiUrl:process.env.EXPO_PUBLIC_API_URL||'http://127.0.0.1:8080/api',allowLocalHttp:process.env.NAAPIT_LOCAL_HTTP==='true'}}};
