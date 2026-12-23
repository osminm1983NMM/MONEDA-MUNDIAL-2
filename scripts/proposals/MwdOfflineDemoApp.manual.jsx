import React from 'react';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar,StyleSheet} from 'react-native';
import MwdOfflineFinancialPreview from './MwdOfflineFinancialPreview.manual.jsx';
// Independent entry point for a future disposable DEMO build only.
export default function MwdOfflineDemoApp(){
 return <SafeAreaProvider><SafeAreaView style={styles.root}><StatusBar barStyle="dark-content"/><MwdOfflineFinancialPreview/></SafeAreaView></SafeAreaProvider>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#fff'}});
