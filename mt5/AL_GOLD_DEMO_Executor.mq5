//+------------------------------------------------------------------+
//| AL GOLD AI - DEMO-only risk-gated execution prototype            |
//| Closed-bar EMA9/21 + RSI + ATR. REAL accounts are hard-blocked.   |
//+------------------------------------------------------------------+
#property strict
#property version "1.00"
#property description "DEMO-only execution with 2% max risk and broker-side SL/TP"

#include <Trade/Trade.mqh>
CTrade trade;

input bool            InpTradingEnabled=false;      // Must be explicitly enabled
input bool            InpEmergencyStop=true;        // STOP is ON by default
input bool            InpManualNewsClearConfirmed=false; // No live calendar: require explicit manual clearance
input double          InpRiskPercent=2.0;           // Hard-capped at 2%
input double          InpDailyLossLimitPercent=4.0; // Equity drawdown from broker server-day start
input int             InpMaxSpreadPoints=120;
input int             InpDeviationPoints=20;
input long            InpExpectedLogin=0;            // Required: exact DEMO login
input string          InpExpectedServer="";          // Required: exact broker server
input ENUM_TIMEFRAMES InpTimeframe=PERIOD_M5;
input ulong           InpMagic=27122026;
input double          InpStopAtrMultiple=1.5;
input double          InpRewardRisk=2.0;
input int             InpTimerSeconds=2;

int hFast=INVALID_HANDLE, hSlow=INVALID_HANDLE, hRsi=INVALID_HANDLE, hAtr=INVALID_HANDLE;
datetime g_lastClosedBar=0;
string g_dayKey="";

bool ReadValue(const int handle,const int shift,double &value)
{
   double data[];
   ArrayResize(data,1);
   if(CopyBuffer(handle,0,shift,1,data)!=1) return false;
   value=data[0];
   return MathIsValidNumber(value);
}

string DayKey()
{
   MqlDateTime dt;
   TimeToStruct(TimeTradeServer(),dt);
   return StringFormat("ALGOLD_DAY_%I64d_%04d%02d%02d",
      AccountInfoInteger(ACCOUNT_LOGIN),dt.year,dt.mon,dt.day);
}

bool AccountSafetyCheck()
{
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO)
   {
      Print("AL GOLD BLOCK: DEMO account required. REAL and contest accounts are blocked.");
      return false;
   }
   if(InpExpectedLogin<=0 || AccountInfoInteger(ACCOUNT_LOGIN)!=InpExpectedLogin)
   {
      Print("AL GOLD BLOCK: set the exact expected DEMO login in EA inputs.");
      return false;
   }
   if(StringLen(InpExpectedServer)<3 || AccountInfoString(ACCOUNT_SERVER)!=InpExpectedServer)
   {
      Print("AL GOLD BLOCK: broker server does not match the configured allowlist.");
      return false;
   }
   if(!TerminalInfoInteger(TERMINAL_CONNECTED) ||
      !TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) ||
      !MQLInfoInteger(MQL_TRADE_ALLOWED))
   {
      Print("AL GOLD BLOCK: terminal connection or Algo Trading permission is off.");
      return false;
   }
   return true;
}

bool DailyLossGuard()
{
   string key=DayKey();
   double equity=AccountInfoDouble(ACCOUNT_EQUITY);
   if(equity<=0) return false;
   if(!GlobalVariableCheck(key))
   {
      GlobalVariableSet(key,equity);
      g_dayKey=key;
      Print("AL GOLD: daily equity baseline set to ",DoubleToString(equity,2));
   }
   double startEquity=GlobalVariableGet(key);
   if(startEquity<=0) return false;
   double floorEquity=startEquity*(1.0-InpDailyLossLimitPercent/100.0);
   if(equity<=floorEquity)
   {
      Print("AL GOLD BLOCK: daily equity loss limit reached. New entries paused.");
      return false;
   }
   return true;
}

bool HasOurPosition()
{
   for(int i=PositionsTotal()-1;i>=0;i--)
   {
      ulong ticket=PositionGetTicket(i);
      if(ticket==0) continue;
      if(PositionGetString(POSITION_SYMBOL)==_Symbol &&
         (ulong)PositionGetInteger(POSITION_MAGIC)==InpMagic)
         return true;
   }
   return false;
}

int VolumeDigits(double step)
{
   for(int d=0;d<=8;d++)
      if(MathAbs(step-NormalizeDouble(step,d))<1e-10) return d;
   return 8;
}

bool SizeVolume(ENUM_ORDER_TYPE type,double entry,double stop,double &volume)
{
   double equity=AccountInfoDouble(ACCOUNT_EQUITY);
   double riskCash=equity*InpRiskPercent/100.0*0.90; // reserve 10% for costs/slippage
   double oneLotProfit=0.0;
   if(!OrderCalcProfit(type,_Symbol,1.0,entry,stop,oneLotProfit)) return false;
   double lossPerLot=MathAbs(oneLotProfit);
   if(lossPerLot<=0 || riskCash<=0) return false;

   double vmin=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN);
   double vmax=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX);
   double step=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP);
   if(vmin<=0 || vmax<vmin || step<=0) return false;

   double raw=MathMin(vmax,riskCash/lossPerLot);
   double sized=MathFloor((raw+1e-10)/step)*step;
   sized=NormalizeDouble(sized,VolumeDigits(step));
   if(sized<vmin)
   {
      Print("AL GOLD BLOCK: broker minimum lot exceeds the 2% risk budget.");
      return false;
   }
   double finalProfit=0.0;
   if(!OrderCalcProfit(type,_Symbol,sized,entry,stop,finalProfit)) return false;
   if(MathAbs(finalProfit)>riskCash+0.01)
   {
      Print("AL GOLD BLOCK: final lot size exceeds risk budget.");
      return false;
   }
   double margin=0.0;
   if(!OrderCalcMargin(type,_Symbol,sized,entry,margin)) return false;
   if(margin<=0 || margin>AccountInfoDouble(ACCOUNT_MARGIN_FREE)*0.8)
   {
      Print("AL GOLD BLOCK: insufficient free margin safety buffer.");
      return false;
   }
   volume=sized;
   return true;
}

void EvaluateClosedBar()
{
   datetime barTime=iTime(_Symbol,InpTimeframe,1);
   if(barTime<=0 || barTime==g_lastClosedBar) return;
   g_lastClosedBar=barTime;

   if(!InpTradingEnabled || InpEmergencyStop) return;
   if(InpRiskPercent<=0 || InpRiskPercent>2.0 ||
      InpDailyLossLimitPercent<=0 || InpDailyLossLimitPercent>10.0 ||
      InpStopAtrMultiple<=0 || InpRewardRisk<1.0 ||
      InpMaxSpreadPoints<=0) return;
   if(!AccountSafetyCheck() || !DailyLossGuard() || HasOurPosition()) return;\n   if(!InpManualNewsClearConfirmed)\n   {\n      Print("AL GOLD BLOCK: no verified live news calendar; manual news-clear confirmation is required.");\n      return;\n   }

   long tradeMode=SymbolInfoInteger(_Symbol,SYMBOL_TRADE_MODE);
   if(tradeMode!=SYMBOL_TRADE_MODE_FULL) return;

   MqlTick tick;
   if(!SymbolInfoTick(_Symbol,tick) || tick.ask<=0 || tick.bid<=0 || tick.ask<tick.bid) return;
   double point=SymbolInfoDouble(_Symbol,SYMBOL_POINT);
   int digits=(int)SymbolInfoInteger(_Symbol,SYMBOL_DIGITS);
   if(point<=0) return;
   double spread=(tick.ask-tick.bid)/point;
   if(spread>InpMaxSpreadPoints)
   {
      Print("AL GOLD BLOCK: spread ",DoubleToString(spread,1)," exceeds limit.");
      return;
   }

   double fast1,fast2,slow1,slow2,rsi1,atr1;
   if(!ReadValue(hFast,1,fast1) || !ReadValue(hFast,2,fast2) ||
      !ReadValue(hSlow,1,slow1) || !ReadValue(hSlow,2,slow2) ||
      !ReadValue(hRsi,1,rsi1) || !ReadValue(hAtr,1,atr1) || atr1<=0) return;

   bool buySignal=(fast2<=slow2 && fast1>slow1 && rsi1>=50.0 && rsi1<=68.0);
   bool sellSignal=(fast2>=slow2 && fast1<slow1 && rsi1>=32.0 && rsi1<=50.0);
   if(!buySignal && !sellSignal) return;

   ENUM_ORDER_TYPE orderType=buySignal?ORDER_TYPE_BUY:ORDER_TYPE_SELL;
   double entry=buySignal?tick.ask:tick.bid;
   double distance=InpStopAtrMultiple*atr1;
   long stopsLevel=SymbolInfoInteger(_Symbol,SYMBOL_TRADE_STOPS_LEVEL);
   double minDistance=(stopsLevel+2)*point;
   if(distance<minDistance) distance=minDistance;

   double sl=buySignal?entry-distance:entry+distance;
   double tp=buySignal?entry+distance*InpRewardRisk:entry-distance*InpRewardRisk;
   sl=NormalizeDouble(sl,digits);
   tp=NormalizeDouble(tp,digits);
   if((buySignal && (sl>=entry || tp<=entry)) ||
      (sellSignal && (sl<=entry || tp>=entry))) return;

   double volume=0.0;
   if(!SizeVolume(orderType,entry,sl,volume)) return;

   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(InpDeviationPoints);
   trade.SetTypeFillingBySymbol(_Symbol);
   bool sent=buySignal
      ? trade.Buy(volume,_Symbol,entry,sl,tp,"AL GOLD DEMO 2R")
      : trade.Sell(volume,_Symbol,entry,sl,tp,"AL GOLD DEMO 2R");

   uint code=trade.ResultRetcode();
   if(!sent || (code!=TRADE_RETCODE_DONE && code!=TRADE_RETCODE_PLACED && code!=TRADE_RETCODE_DONE_PARTIAL))
      Print("AL GOLD order rejected. Retcode=",code," ",trade.ResultRetcodeDescription());
   else
      Print("AL GOLD DEMO order accepted: ",buySignal?"BUY":"SELL",
            " volume=",DoubleToString(volume,VolumeDigits(SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP))),
            " SL=",DoubleToString(sl,digits)," TP=",DoubleToString(tp,digits),
            ". Broker-side SL/TP attached.");
}

int OnInit()
{
   if(InpRiskPercent<=0 || InpRiskPercent>2.0 || InpDailyLossLimitPercent<=0 ||
      InpDailyLossLimitPercent>10.0 || InpMaxSpreadPoints<=0 ||
      InpStopAtrMultiple<=0 || InpRewardRisk<1.0 ||
      InpExpectedLogin<=0 || StringLen(InpExpectedServer)<3)
   {
      Print("AL GOLD: invalid or missing safety inputs; initialization blocked.");
      return INIT_PARAMETERS_INCORRECT;
   }
   hFast=iMA(_Symbol,InpTimeframe,9,0,MODE_EMA,PRICE_CLOSE);
   hSlow=iMA(_Symbol,InpTimeframe,21,0,MODE_EMA,PRICE_CLOSE);
   hRsi=iRSI(_Symbol,InpTimeframe,14,PRICE_CLOSE);
   hAtr=iATR(_Symbol,InpTimeframe,14);
   if(hFast==INVALID_HANDLE || hSlow==INVALID_HANDLE ||
      hRsi==INVALID_HANDLE || hAtr==INVALID_HANDLE)
   {
      Print("AL GOLD: indicator initialization failed.");
      return INIT_FAILED;
   }
   trade.SetExpertMagicNumber(InpMagic);
   EventSetTimer(MathMax(1,InpTimerSeconds));
   Print("AL GOLD DEMO executor loaded. TradingEnabled=",InpTradingEnabled,
         " EmergencyStop=",InpEmergencyStop,
         ". REAL accounts are hard-blocked in source code.");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   if(hFast!=INVALID_HANDLE) IndicatorRelease(hFast);
   if(hSlow!=INVALID_HANDLE) IndicatorRelease(hSlow);
   if(hRsi!=INVALID_HANDLE) IndicatorRelease(hRsi);
   if(hAtr!=INVALID_HANDLE) IndicatorRelease(hAtr);
}

void OnTimer()
{
   EvaluateClosedBar();
}

void OnTick()
{
   // Decisions are made only by OnTimer using completed candles.
}
//+------------------------------------------------------------------+
