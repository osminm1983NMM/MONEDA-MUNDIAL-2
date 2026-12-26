import React from 'react';
import {View,Text,Button} from 'react-native';
import {reviewRemittance} from './quoteReview';

export default function RemittanceDraftScreen({input,onReview}) {
 let result;
 try { result=reviewRemittance(input); } catch { return <Text>Cotización DEMO no disponible.</Text>; }
 const d=result.disclosure;
 const money=(c)=>(c/100).toFixed(2);
 return <View accessibilityLabel="Cotización de remesa DEMO">
 <Text>Simulación USD a HNL — sin dinero real</Text>
 <Text>Envío: USD {money(d.sendCents)}</Text>
 <Text>Comisión: USD {money(d.feeCents)}</Text>
 <Text>Total: USD {money(d.totalCents)}</Text>
 <Text>Beneficiario: HNL {money(d.receiveCentavos)}</Text>
 <Text>Tasa ilustrativa: {result.quote.rateNumerator/result.quote.rateDenominator} HNL por USD.</Text>
 <Text>Tipo de cambio ilustrativo. Requiere verificación del servidor.</Text>
 <Button title="Revisar simulación" disabled={typeof onReview!=='function'} onPress={()=>onReview(result)}/>
 </View>;
}
