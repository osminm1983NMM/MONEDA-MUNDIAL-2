# Fixed synthetic asset stress overview — proposed, not executed

Independent module 084ff2daa98f38e9ed719f54335152e9fcfc2afa and six draft cases 5837c750b8dd424ceb09046b85b35ecc7f2a47e8. Reuses existing stable reserve/redemption and variable supply/allocation arithmetic; no application integration or new build input.

Stable fixture: 100000 cents hypothetical liabilities, 80000 example eligible reserve, 20000 shortfall. A 1000-cent request updates pending redemption 10000→11000; example settlement must reject insufficient coverage. Canceling 5000 reduces pending to 6000, without reducing modeled liabilities/reserve. This is generated arithmetic, not real reserve verification.

Variable fixture: 10000 example maximum units, 7000 example issued, 2500 reserved, 500 available. Reserve 500 to exhaust capacity, reject 1 more unit, then release 750 to recover unused capacity. No real issuance, reservation, transfer, price feed, or actual supply claims. This is not a final Coin Wins supply or name decision.

The remittance module/pinned integrated APK source remains unchanged. No database/network, real funds, balances, Supabase, main, or installed app changes. Six cases are prepared but not executed; separate approval required.
