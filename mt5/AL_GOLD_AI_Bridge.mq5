//+------------------------------------------------------------------+
//| AL GOLD AI - Universal XM MT5 Data Bridge (READ-ONLY)            |
//| Sends symbol metadata and requested candles to the Cloudflare API |
//| This EA DOES NOT place, modify or close trading orders.           |
//+------------------------------------------------------------------+
#property strict
#property version   "1.01"
#property description "Read-only market data bridge for AL GOLD AI"

input string InpWorkerURL = "https://YOUR-WORKER.workers.dev";
input string InpBridgeToken = "PASTE_MT5_BRIDGE_TOKEN_HERE";
input int    InpTimerSeconds = 2;
input int    InpSymbolsRefreshSeconds = 60;
input int    InpBarsToSend = 150;
input int    InpMaxSymbols = 3000;

datetime g_last_symbols_push = 0;
datetime g_last_request_poll = 0;
bool g_busy = false;

//--- JSON escaping for strings
string JsonEscape(const string value)
{
   string out = "";
   for(int i=0; i<StringLen(value); i++)
   {
      ushort c = StringGetCharacter(value,i);
      if(c==34) out += "\\\"";
      else if(c==92) out += "\\\\";
      else if(c==10) out += "\\n";
      else if(c==13) out += "\\r";
      else if(c==9) out += "\\t";
      else out += ShortToString(c);
   }
   return out;
}

string TfName(const ENUM_TIMEFRAMES tf)
{
   switch(tf)
   {
      case PERIOD_M1: return "1m";
      case PERIOD_M5: return "5m";
      case PERIOD_M15: return "15m";
      case PERIOD_M30: return "30m";
      case PERIOD_H1: return "1h";
      case PERIOD_H4: return "4h";
      case PERIOD_D1: return "1d";
   }
   return "";
}

bool ParseTf(const string tf,ENUM_TIMEFRAMES &result)
{
   if(tf=="1m") result=PERIOD_M1;
   else if(tf=="5m") result=PERIOD_M5;
   else if(tf=="15m") result=PERIOD_M15;
   else if(tf=="30m") result=PERIOD_M30;
   else if(tf=="1h") result=PERIOD_H1;
   else if(tf=="4h") result=PERIOD_H4;
   else if(tf=="1d") result=PERIOD_D1;
   else return false;
   return true;
}

string JsonString(const string json,const string key)
{
   string needle = "\"" + key + "\":\"";
   int p = StringFind(json,needle);
   if(p<0) return "";
   p += StringLen(needle);
   string value = "";
   bool escaped = false;
   for(int i=p; i<StringLen(json); i++)
   {
      ushort c=StringGetCharacter(json,i);
      if(escaped)
      {
         if(c==110) value+="\n";
         else if(c==114) value+="\r";
         else if(c==116) value+="\t";
         else value+=ShortToString(c);
         escaped=false;
      }
      else if(c==92) escaped=true;
      else if(c==34) break;
      else value+=ShortToString(c);
   }
   return value;
}

bool HttpPost(const string path,const string body,string &response)
{
   string base=InpWorkerURL;
   while(StringLen(base)>0 && StringSubstr(base,StringLen(base)-1,1)=="/")
      base=StringSubstr(base,0,StringLen(base)-1);
   string headers="Content-Type: application/json\r\nAuthorization: Bearer "+InpBridgeToken+"\r\n";
   char data[],result[];
   int n=StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
   if(n>0) ArrayResize(data,n-1);
   string result_headers;
   ResetLastError();
   int status=WebRequest("POST",base+path,headers,12000,data,result,result_headers);
   if(status==-1)
   {
      Print("AL GOLD AI bridge POST failed. Error=",GetLastError(),
            ". Add Worker HTTPS URL to MT5: Tools > Options > Expert Advisors > Allow WebRequest.");
      return false;
   }
   response=CharArrayToString(result,0,-1,CP_UTF8);
   if(status<200 || status>=300)
   {
      Print("AL GOLD AI bridge HTTP ",status,": ",response);
      return false;
   }
   return true;
}

bool HttpGet(const string path,string &response)
{
   string base=InpWorkerURL;
   while(StringLen(base)>0 && StringSubstr(base,StringLen(base)-1,1)=="/")
      base=StringSubstr(base,0,StringLen(base)-1);
   string headers="Authorization: Bearer "+InpBridgeToken+"\r\n";
   char data[],result[];
   string result_headers;
   ResetLastError();
   int status=WebRequest("GET",base+path,headers,8000,data,result,result_headers);
   if(status==-1)
   {
      Print("AL GOLD AI bridge GET failed. Error=",GetLastError());
      return false;
   }
   response=CharArrayToString(result,0,-1,CP_UTF8);
   return (status>=200 && status<300);
}

string Num(const double value,const int digits=8)
{
   return DoubleToString(value,digits);
}

bool PushSymbols()
{
   int total=SymbolsTotal(false);
   int count=MathMin(total,InpMaxSymbols);
   string body="{\"broker\":\"XM MT5\",\"symbols\":[";
   int added=0;
   for(int i=0;i<count;i++)
   {
      string sym=SymbolName(i,false);
      if(sym=="") continue;
      SymbolSelect(sym,true);
      MqlTick tick;
      bool has_tick=SymbolInfoTick(sym,tick);
      long trade_mode=SymbolInfoInteger(sym,SYMBOL_TRADE_MODE);
      long digits=SymbolInfoInteger(sym,SYMBOL_DIGITS);
      double vmin=SymbolInfoDouble(sym,SYMBOL_VOLUME_MIN);
      double vstep=SymbolInfoDouble(sym,SYMBOL_VOLUME_STEP);
      double vmax=SymbolInfoDouble(sym,SYMBOL_VOLUME_MAX);
      double contract=SymbolInfoDouble(sym,SYMBOL_TRADE_CONTRACT_SIZE);
      if(added>0) body+=",";
      body+="{\"symbol\":\""+JsonEscape(sym)+"\",";
      body+="\"description\":\""+JsonEscape(SymbolInfoString(sym,SYMBOL_DESCRIPTION))+"\",";
      body+="\"path\":\""+JsonEscape(SymbolInfoString(sym,SYMBOL_PATH))+"\",";
      body+="\"bid\":"+(has_tick?Num(tick.bid,(int)digits):"null")+",";
      body+="\"ask\":"+(has_tick?Num(tick.ask,(int)digits):"null")+",";
      body+="\"trade_mode\":"+IntegerToString((int)trade_mode)+",";
      body+="\"digits\":"+IntegerToString((int)digits)+",";
      body+="\"contract_size\":"+Num(contract,2)+",";
      body+="\"volume_min\":"+Num(vmin,4)+",";
      body+="\"volume_step\":"+Num(vstep,4)+",";
      body+="\"volume_max\":"+Num(vmax,4)+"}";
      added++;
   }
   body+="]}";
   string response;
   bool ok=HttpPost("/api/mt5-symbols-push",body,response);
   if(ok)
   {
      g_last_symbols_push=TimeCurrent();
      Print("AL GOLD AI: sent ",added," of ",total," MT5 symbols.");
   }
   return ok;
}

bool SendRequestedMarket(const string request_json)
{
   string id=JsonString(request_json,"id");
   string symbol=JsonString(request_json,"symbol");
   string tf_name=JsonString(request_json,"timeframe");
   if(id=="" || symbol=="" || tf_name=="")
   {
      Print("AL GOLD AI: invalid market request received: ",request_json);
      return false;
   }
   ENUM_TIMEFRAMES tf;
   if(!ParseTf(tf_name,tf))
   {
      Print("AL GOLD AI: unsupported timeframe: ",tf_name);
      return false;
   }
   if(!SymbolSelect(symbol,true))
   {
      Print("AL GOLD AI: symbol not available in this MT5 terminal: ",symbol);
      return false;
   }
   MqlRates rates[];
   ArraySetAsSeries(rates,false);
   // Shift 1 excludes the still-forming candle so AI signals do not repaint intrabar.
   int copied=CopyRates(symbol,tf,1,InpBarsToSend,rates);
   if(copied<50)
   {
      Print("AL GOLD AI: not enough history for ",symbol," ",tf_name,
            ". Bars received=",copied,". Open this chart once or download history.");
      return false;
   }
   int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
   string body="{\"id\":\""+JsonEscape(id)+"\",";
   body+="\"symbol\":\""+JsonEscape(symbol)+"\",";
   body+="\"timeframe\":\""+tf_name+"\",";
   body+="\"description\":\""+JsonEscape(SymbolInfoString(symbol,SYMBOL_DESCRIPTION))+"\",";
   body+="\"bars\":[";
   for(int i=0;i<copied;i++)
   {
      if(i>0) body+=",";
      body+="{\"time\":"+IntegerToString((long)rates[i].time)+",";
      body+="\"open\":"+Num(rates[i].open,digits)+",";
      body+="\"high\":"+Num(rates[i].high,digits)+",";
      body+="\"low\":"+Num(rates[i].low,digits)+",";
      body+="\"close\":"+Num(rates[i].close,digits)+",";
      body+="\"volume\":"+IntegerToString((long)rates[i].tick_volume)+"}";
   }
   body+="]}";
   string response;
   bool ok=HttpPost("/api/mt5-market-push",body,response);
   if(ok) Print("AL GOLD AI: market data sent for ",symbol," ",tf_name,
                " (",copied," bars).");
   return ok;
}

void PollRequests()
{
   string response;
   if(!HttpGet("/api/mt5-next-request",response)) return;
   if(StringFind(response,"\"request\":null")>=0) return;
   int p=StringFind(response,"\"request\":");
   if(p<0) return;
   string req=StringSubstr(response,p+10);
   SendRequestedMarket(req);
}

int OnInit()
{
   if(StringFind(InpWorkerURL,"https://")!=0 ||
      InpBridgeToken=="" ||
      InpBridgeToken=="PASTE_MT5_BRIDGE_TOKEN_HERE")
   {
      Print("AL GOLD AI: set InpWorkerURL and InpBridgeToken in EA inputs.");
      return INIT_PARAMETERS_INCORRECT;
   }
   EventSetTimer(MathMax(1,InpTimerSeconds));
   Print("AL GOLD AI read-only MT5 bridge started. No trading functions are enabled.");
   PushSymbols();
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   if(g_busy) return;
   g_busy=true;
   if(g_last_symbols_push==0 ||
      TimeCurrent()-g_last_symbols_push>=MathMax(15,InpSymbolsRefreshSeconds))
      PushSymbols();
   PollRequests();
   g_busy=false;
}

void OnTick()
{
   // Deliberately empty: this EA only transmits market data.
}
//+------------------------------------------------------------------+
