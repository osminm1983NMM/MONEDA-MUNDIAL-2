import React from 'react';
import {ScrollView, StatusBar, StyleSheet, Text} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import OfflineSixPillarRemittanceWithReview from './OfflineSixPillarRemittanceWithReview.draft.jsx';

// Independent candidate entry. There is no connected-mode switch or fallback.
// All remittance and digital-asset examples are synthetic and session-local.
// Independent six-pillar DEMO entry; build only after separate authorization.
export default function OfflineSixPillarWithReviewApp(){
 return <SafeAreaProvider>
  <SafeAreaView style={s.root}>
   <StatusBar barStyle="light-content" backgroundColor="#07111f"/>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
    <Text testID="mwd_title" accessibilityRole="header" style={s.title}>MONEDA MUNDIAL 2.0</Text>
    <Text testID="mwd_offline_banner" style={s.tag}>DEMO • OFFLINE</Text>
    <OfflineSixPillarRemittanceWithReview/>
    <Text testID="mwd_validation_notice" style={s.notice}>Vista integrada de seis pilares, pendiente de pruebas / Six-pillar preview pending tests.</Text>
   </ScrollView>
  </SafeAreaView>
 </SafeAreaProvider>;
}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:'#07111f'},
 body:{padding:16,gap:12},
 title:{color:'#fff',fontSize:24,fontWeight:'700'},
 tag:{color:'#ffdc91',fontSize:13,fontWeight:'700'},
 notice:{color:'#cbd5e1',fontSize:13}
});
