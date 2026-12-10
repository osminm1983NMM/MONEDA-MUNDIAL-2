// Root entry only for a separately packaged, disposable unified LAB build.
import React, {useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
// Load only the selected environment. A process must not switch between auth contexts.
const loadMode=mode=>mode==='demo'?require('./DemoApp').default:require('./HostedFinancialLab').default;

const {createModeLatch}=require('./financial-sandbox/mobile/unified-mode-latch.cjs');
const latch=createModeLatch();

export default function UnifiedLab(){
 const [mode,setMode]=useState(()=>latch.current());
 const choose=next=>setMode(latch.choose(next));
 const Selected=mode===null?null:loadMode(mode);
 return <SafeAreaProvider><SafeAreaView style={styles.page}>
  <Text style={mode===null?styles.warning:styles.activeWarning}>{mode===null?'MONEDA MUNDIAL · LAB UNIFICADO · SIN DINERO REAL':mode==='demo'?'DEMO · SIN DINERO REAL':'LAB FINANCIERO · SOLO LECTURA · SIN DINERO REAL'}</Text>
  {mode===null?<View style={styles.menu}>
   <Text style={styles.text}>Elige un entorno de pruebas. Sus cuentas y saldos son independientes.</Text>
   <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={()=>choose('demo')}><Text style={styles.label}>DEMO · Créditos ficticios MWD</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={()=>choose('financial')}><Text style={styles.label}>LAB financiero · Consultas de solo lectura</Text></TouchableOpacity>
  </View>:<>
   <Text style={styles.hint}>Para cambiar de entorno, cierra y vuelve a abrir la aplicación.</Text>
   <View style={styles.body}><Selected/></View>
  </>}
 </SafeAreaView></SafeAreaProvider>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:'#09182a'},body:{flex:1,minHeight:0,overflow:'hidden'},activeWarning:{color:'#f4cc81',fontWeight:'700',paddingHorizontal:8,paddingTop:4,textAlign:'center',fontSize:13},hint:{color:'#d4e0f1',paddingHorizontal:8,paddingBottom:5,textAlign:'center',fontSize:11},warning:{color:'#f4cc81',fontWeight:'700',padding:8,textAlign:'center'},menu:{padding:20,gap:16},text:{color:'#fff',fontSize:16},button:{backgroundColor:'#234f8e',padding:12,margin:4,borderRadius:8},label:{color:'#fff',textAlign:'center',fontWeight:'600'}});
