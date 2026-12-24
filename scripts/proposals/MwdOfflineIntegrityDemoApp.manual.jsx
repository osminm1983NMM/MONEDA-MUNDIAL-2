import React from 'react';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar,StyleSheet} from 'react-native';
import MwdOfflineIntegrityFinancialPreview from './MwdOfflineIntegrityFinancialPreview.manual.jsx';
// Isolated candidate entry only; the existing App.js and Android package remain unchanged.
export default function MwdOfflineIntegrityDemoApp(){
 return <SafeAreaProvider><SafeAreaView style={styles.root}><StatusBar barStyle="dark-content"/><MwdOfflineIntegrityFinancialPreview/></SafeAreaView></SafeAreaProvider>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#fff'}});
