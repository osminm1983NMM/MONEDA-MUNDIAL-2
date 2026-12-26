import React from 'react';
import {View,Text} from 'react-native';
import {previewTransferReview} from './transferReview';
export default function TransferReviewScreen({input}){
 let review;
 try{review=previewTransferReview(input);}catch{return <Text accessibilityRole="alert">Solicitud DEMO inválida.</Text>;}
 const {recipient,review:financial}=review.draft;
 const d=financial.disclosure;
 return <View><Text>Revisión de remesa DEMO</Text><Text>Destino: Honduras</Text><Text>Beneficiario: {recipient.recipientCode}</Text><Text>Entrega: {recipient.deliveryMethod==='CASH_PICKUP'?'Retiro en efectivo':'Depósito bancario'}</Text><Text>Total USD: {(d.totalCents/100).toFixed(2)}</Text><Text>Recibe HNL: {(d.receiveCentavos/100).toFixed(2)}</Text><Text>Envío deshabilitado: beneficiario y cotización pendientes de verificación.</Text></View>;
}
