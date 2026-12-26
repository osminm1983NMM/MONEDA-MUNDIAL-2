import { createDemoPayGateway } from '../payGateway';

const intent = Object.freeze({mode:'DEMO',asset:'MWD',amountCents:100,requestId:'12345678-1234-4234-8234-123456789abc',kind:'phone',alias:'+13015550123'});
const token = 'A'.repeat(43);
function fixture() {
  const transport = {mode:'DEMO',resolveRecipient:jest.fn(async()=>({token})),confirmTransfer:jest.fn(async()=>({status:'demo'}))};
  return {transport,gateway:createDemoPayGateway(transport)};
}
describe('Pay gateway isolation',()=>{
  test('rejects live transport',()=>expect(()=>createDemoPayGateway({mode:'LIVE'})).toThrow());
  test('rejects incomplete transport',()=>expect(()=>createDemoPayGateway({mode:'DEMO'})).toThrow());
  test('resolves DEMO intent',async()=>{const {gateway,transport}=fixture();await gateway.resolve(intent);expect(transport.resolveRecipient).toHaveBeenCalledWith(intent);});
  test('rejects live intent',async()=>{const {gateway,transport}=fixture();await expect(gateway.resolve({...intent,mode:'LIVE'})).rejects.toThrow();expect(transport.resolveRecipient).not.toHaveBeenCalled();});
  test('requires explicit confirmation',async()=>{const {gateway,transport}=fixture();await expect(gateway.confirm(intent,token,false)).rejects.toThrow();expect(transport.confirmTransfer).not.toHaveBeenCalled();});
  test('rejects invalid token',async()=>{const {gateway,transport}=fixture();await expect(gateway.confirm(intent,'bad',true)).rejects.toThrow();expect(transport.confirmTransfer).not.toHaveBeenCalled();});
  test('passes confirmed DEMO request',async()=>{const {gateway,transport}=fixture();await gateway.confirm(intent,token,true);expect(transport.confirmTransfer).toHaveBeenCalledWith(intent,token);});
  test('rejects non-MWD asset',async()=>{const {gateway,transport}=fixture();await expect(gateway.confirm({...intent,asset:'USD'},token,true)).rejects.toThrow();expect(transport.confirmTransfer).not.toHaveBeenCalled();});
});
