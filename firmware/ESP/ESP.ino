// DS18B20 CODE -- TEMPERATURE SENSOR
#include <OneWire.h>
#include <DallasTemperature.h>
#define DS18_PIN 4

#include <NMEAGPS.h>
//ESP32
HardwareSerial mySerial(1);
HardwareSerial GPS_SERIAL(2); //ESP32 // PIN 16-17
HardwareSerial & gps_port = GPS_SERIAL; // an alias

//Analog CODE
const uint8_t MxD_An_ = 1,Mx_Av_ = 5;
uint16_t An_Pin[MxD_An_]={34};

typedef struct Data {
  float GPS_Lat_Cur,GPS_Lon_Cur,GPS_DistVsBase;
  int SystemStatus=0;
  float An_Val[5];
  uint32_t An_RawNano[4];
  uint32_t An_Raw[5];
  float DS18_TempC = NAN;
};Data MyD_;

typedef struct DataS {
  bool RawOut=1;
  float GPS_Base_Lat=14.156815147;
  float GPS_Base_Lon=121.399476624;
 
  int An_LowCal[5][2]={{0,0},{0,410},{0,0},{0,0},{0,0}}; 
  int An_HighCal[5][2]={{0,100},{100,918},{0,100},{0,100},{0,100}};
  float DS18_Offset_C=0;
  String Title = "TITLE";
};DataS MyS_;

//##LCD CODE
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
uint8_t LCD_MENU=0;unsigned long LCD_MS;const uint8_t Mx_LCD_Str=20,LCD_col=20,LCD_row=4;
LiquidCrystal_I2C lcd(0x27, LCD_col, LCD_row);


//FIREBASE CODE
#include <WiFi.h>
#include <WiFiManager.h>
#include <Firebase_ESP_Client.h>
#define DB_URL "arduinoproject-7c8cf-default-rtdb.firebaseio.com"
#include "secrets.h"
FirebaseData fbdo; FirebaseAuth auth;FirebaseConfig config;

bool FBget_Stat=0;const String DeviceID="LSPU_WATER_QUALITY";
const String SentLink=DeviceID+"/Data";
const String GetLink=DeviceID+"/Settings";
  
String FB_SentVal[3][14]={"GPS_Lat_Cur","GPS_Lon_Cur","SystemStatus","An_Val0","An_Val1","An_Val2","An_Val3","An_Val4","An_Raw0","An_Raw1","An_Raw2","An_Raw3","An_Raw4","DS18_TempC"};//0 name //1 value//2 old
String FB_GetVal[2][23]={"RawOut","An_LowCal00","An_LowCal01","An_LowCal10","An_LowCal11","An_LowCal20","An_LowCal21","An_LowCal30","An_LowCal31","An_LowCal40","An_LowCal41",
  "An_HighCal00","An_HighCal01","An_HighCal10","An_HighCal11","An_HighCal20","An_HighCal21","An_HighCal30","An_HighCal31","An_HighCal40","An_HighCal41","DS18_Offset_C","TITLE"}; //0 name //1 value

TaskHandle_t Task1;

template<size_t n>
void FB_GetJson(String path, String (&values)[2][n], uint8_t index, int interval, int logLevel);
template<size_t n>
void FB_SentJson(String path, String (&values)[3][n], uint8_t index, int interval, bool updateAll, int logLevel);

void setup(){Serial.begin(115200); 
  mySerial.begin(115200, SERIAL_8N1, 18, 19);
  
  Serial.println("LSPU WATER QULITY");
  Init_An_Device();

  WM_AutoConnect(WIFI_PORTAL_SSID, WIFI_PORTAL_PASSWORD);
  if(WiFi.status()==WL_CONNECTED){config.database_url=DB_URL;config.signer.tokens.legacy_token=FIREBASE_LEGACY_TOKEN;Firebase.begin(&config,&auth);Firebase.reconnectWiFi(true);}

  xTaskCreatePinnedToCore(Tsk1, "Task1", 8182, NULL, 2, &Task1, 0); //12288 //8182 //4096

}


void SerialCom_Rcv(Stream *s,uint8_t I_,bool pOut){if(s->available()>1){char D[64];strcpy(D,s->readStringUntil('\n').c_str());if(pOut)Serial.println(D);Split_(String(D),I_,',',false);}}
void Split_(String DS,uint8_t I_,char d_,bool pOut){char S_DA[2][10][15];String DA_[10];DS.remove(DS.indexOf('\n'),1);DS.remove(DS.indexOf((char)13),1);int d_I=0;int d_I2=DS.indexOf(d_);
  while(d_I2!=-1){strcpy(S_DA[I_][d_I],DS.substring(0,d_I2).c_str());DA_[d_I]=S_DA[I_][d_I];DS=DS.substring(d_I2+1);d_I2=DS.indexOf(d_);d_I++;}DA_[d_I]=DS;strcpy(S_DA[I_][d_I],DS.c_str());
  if(pOut)for(int i=0;i<=d_I;i++){Serial.println("Data "+String(i)+":\t"+DA_[i]+" ");}
  if(I_==0){
    if(DA_[0].equalsIgnoreCase("gpsDVB")){ MyS_.GPS_Base_Lat=DA_[1].toFloat(); MyS_.GPS_Base_Lon=DA_[2].toFloat(); Serial.println("UPDATE DistVsBase BASE LAT LON"); }
    if(DA_[0].equalsIgnoreCase("DS18_Offset")){MyS_.DS18_Offset_C=String(DA_[1]).toFloat();}
  
    }
  else if(I_==1){
      MyD_.SystemStatus=DA_[0].toInt();
      MyD_.An_RawNano[0]=DA_[1].toInt();
      MyD_.An_RawNano[1]=DA_[2].toInt();
      MyD_.An_RawNano[2]=DA_[3].toInt();
      MyD_.An_RawNano[3]=DA_[4].toInt();
    }
    
  }

void Tsk1(void *pvParameters){Serial.println(F("Task1>>"));delay(200);for(;;){delay(2);
  Get_NEOGPS_Val(17,16,true); //rx//tx
//  SerialCom_Rcv(&Serial,0,true);
  SerialCom_Rcv(&mySerial,1,false);
  Get_DS18_Val(false);
  if(FBget_Stat){
    if(MyD_.SystemStatus==0){ //get PH
      Get_Analog_Average_wCal(MyD_.An_RawNano[0],0,50,0,1024,MyD_.An_Val[0],MyD_.An_Raw[0],MyS_.An_LowCal[0][0],MyS_.An_LowCal[0][1],MyS_.An_HighCal[0][0],MyS_.An_HighCal[0][1],false);
      }
    else if(MyD_.SystemStatus==1){ //get DO
      Get_Analog_Average_wCal(MyD_.An_RawNano[1],1,50,0,1024,MyD_.An_Val[1],MyD_.An_Raw[1],MyS_.An_LowCal[1][0],MyS_.An_LowCal[1][1],MyS_.An_HighCal[1][0],MyS_.An_HighCal[1][1],false);
      }
    else if(MyD_.SystemStatus==2){ //get TDS
      Get_Analog_Average_wCal(MyD_.An_RawNano[2],2,50,0,1024,MyD_.An_Val[2],MyD_.An_Raw[2],MyS_.An_LowCal[2][0],MyS_.An_LowCal[2][1],MyS_.An_HighCal[2][0],MyS_.An_HighCal[2][1],false);
      }  
    //get turbi
    Get_Analog_Average_wCal(analogRead(An_Pin[0]),3,50,0,4096,MyD_.An_Val[3],MyD_.An_Raw[3],MyS_.An_LowCal[3][0],MyS_.An_LowCal[3][1],MyS_.An_HighCal[3][0],MyS_.An_HighCal[3][1],false); 
    Get_Analog_Average_wCal(MyD_.An_RawNano[3],4,50,0,1024,MyD_.An_Val[4],MyD_.An_Raw[4],MyS_.An_LowCal[4][0],MyS_.An_LowCal[4][1],MyS_.An_HighCal[4][0],MyS_.An_HighCal[4][1],false);  
  }
  
  if(MyS_.RawOut==0){
    LCD_Update_Line(2, 0, 1, String(MyD_.SystemStatus).c_str(), false, 0); 
    LCD_Update_Line(2, 1, 1, String(MyD_.An_Val[0]).c_str(), false, 1); 
    LCD_Update_Line(2, 2, 1, String(MyD_.An_Val[1]).c_str(), false, 2); 
    LCD_Update_Line(2, 3, 1, String(MyD_.An_Val[2]).c_str(), false, 3); 
  
    LCD_Update_Line(14, 0, 1, String(MyD_.An_Val[3]).c_str(), false, 4); 
    LCD_Update_Line(13, 1, 1, String(MyD_.DS18_TempC,1).c_str(), false, 5);
    LCD_Update_Line(14, 2, 1, String(MyD_.An_Val[4]).c_str(), false, 6);  
  }
  else{
    LCD_Update_Line(2, 0, 1, String(MyD_.SystemStatus).c_str(), false, 0); 
    LCD_Update_Line(2, 1, 1, String(MyD_.An_Raw[0]).c_str(), false, 1); 
    LCD_Update_Line(2, 2, 1, String(MyD_.An_Raw[1]).c_str(), false, 2); 
    LCD_Update_Line(2, 3, 1, String(MyD_.An_Raw[2]).c_str(), false, 3); 
  
    LCD_Update_Line(14, 0, 1, String(MyD_.An_Raw[3]).c_str(), false, 4); 
    LCD_Update_Line(13, 1, 1, String(MyD_.DS18_TempC,1).c_str(), false, 5); 
    LCD_Update_Line(14, 2, 1, String(MyD_.An_Raw[4]).c_str(), false, 6); 
    }
//  LCD_Update_Line(12, 2, 1, String(MyD_.An_RawNano[1]).c_str(), false, 0); 
//  LCD_Update_Line(12, 3, 1, String(MyD_.An_RawNano[2]).c_str(), false, 0); 
  LCD_LoopFunction(100,400,150,10);   
}}

void loop()
{
  if (!Firebase.ready()) {
    delay(100);
    return;
  }
  if(FBget_Stat){
    FB_SentVal[1][0]=String(MyD_.GPS_Lat_Cur,9);
    FB_SentVal[1][1]=String(MyD_.GPS_Lon_Cur,9);
    FB_SentVal[1][2]=String(MyD_.SystemStatus);
    FB_SentVal[1][3]=String(MyD_.An_Val[0] / 100.0, 2);
    FB_SentVal[1][4]=String(MyD_.An_Val[1] / 100.0, 2);
    FB_SentVal[1][5]=String(MyD_.An_Val[2]);
    FB_SentVal[1][6]=String(MyD_.An_Val[3]);
    FB_SentVal[1][7]=String(MyD_.An_Val[4]);
    FB_SentVal[1][8]=String(MyD_.An_Raw[0]);
    FB_SentVal[1][9]=String(MyD_.An_Raw[1]);
    FB_SentVal[1][10]=String(MyD_.An_Raw[2]);
    FB_SentVal[1][11]=String(MyD_.An_Raw[3]);
    FB_SentVal[1][12]=String(MyD_.An_Raw[4]);
    FB_SentVal[1][13]=String(MyD_.DS18_TempC);
    FB_SentJson(SentLink,FB_SentVal,0,250,false,2); // link,Data,index,Delay_MS,UpdateOld,pOut 1-ok 2-all

  }
  FB_GetJson(GetLink,FB_GetVal,0,919,1);
  delay(2);
}



////FIREBASE CODE
template<size_t n>void FB_GetJson(String L_,String (&arr)[2][n],uint8_t I_,int MSD_,int pOut){static unsigned long MS[5];if(MS[I_]<millis()){MS[I_]=millis()+MSD_;FirebaseJson json;String D_[n],
  FB_Out=Firebase.RTDB.getJSON(&fbdo,L_,&json)?"ok":fbdo.errorReason().c_str();if(FB_Out=="ok"){if(pOut){Serial.println("Get FireBase> "+FB_Out);}for(int i=0;i<sizeof(arr[0])/sizeof(arr[0]
  [0]);i++){FirebaseJsonData result;json.get(result,arr[0][i]);if(result.success){String DataR=result.to<String>();for(int j=0;j<10;j++){DataR.remove(DataR.indexOf('"'),1);DataR.remove(
  DataR.indexOf('\\'),1);}arr[1][i]=DataR;D_[i]=DataR;}if(pOut==2){Serial.println("\t"+arr[0][i]+" = "+D_[i]);}}MS[I_]=millis()+MSD_;FBget_Stat=1;
  //UPDATE HERE USING D_[i] for value .toInt() .toFloat() -- use I_ 
  MyS_.RawOut=D_[0].toInt();
  MyS_.An_LowCal[0][0]=D_[1].toInt();
  MyS_.An_LowCal[0][1]=D_[2].toInt();
  MyS_.An_LowCal[1][0]=D_[3].toInt();
  MyS_.An_LowCal[1][1]=D_[4].toInt();
  MyS_.An_LowCal[2][0]=D_[5].toInt();
  MyS_.An_LowCal[2][1]=D_[6].toInt();
  MyS_.An_LowCal[3][0]=D_[7].toInt();
  MyS_.An_LowCal[3][1]=D_[8].toInt();
  MyS_.An_LowCal[4][0]=D_[9].toInt();
  MyS_.An_LowCal[4][1]=D_[10].toInt();
  
  MyS_.An_HighCal[0][0]=D_[11].toInt();
  MyS_.An_HighCal[0][1]=D_[12].toInt();
  MyS_.An_HighCal[1][0]=D_[13].toInt();
  MyS_.An_HighCal[1][1]=D_[14].toInt();
  MyS_.An_HighCal[2][0]=D_[15].toInt();
  MyS_.An_HighCal[2][1]=D_[16].toInt();
  MyS_.An_HighCal[3][0]=D_[17].toInt();
  MyS_.An_HighCal[3][1]=D_[18].toInt();
   MyS_.An_HighCal[4][0]=D_[19].toInt();
  MyS_.An_HighCal[4][1]=D_[20].toInt();
  
  MyS_.DS18_Offset_C=D_[21].toFloat();
  MyS_.Title=D_[22];

    }
  }
}
  
  
template<size_t n>void FB_SentJson(String L_,String (&arr)[3][n],uint8_t I_,int MSD_,bool UpdateOld,int pOut){static unsigned long MS[5];if(MS[I_]<millis()){FirebaseJson json;String FBstr;
  for(int i=0;i<sizeof(arr[0])/sizeof(arr[0][0]);i++){if(UpdateOld){json.add(arr[0][i],String(arr[1][i]));}else if(arr[1][i]!=arr[2][i] && !UpdateOld){json.add(arr[0][i],String(arr[1][i]));
  }}json.toString(FBstr,true);if(FBstr.length()>1){String FB_Out=Firebase.RTDB.updateNode(&fbdo,L_,&json)?"ok":fbdo.errorReason().c_str();FBstr.remove(FBstr.indexOf('{'),1);if(FB_Out=="ok")
  {for(int i=0;i<sizeof(arr[0])/sizeof(arr[0][0]);i++){arr[2][i]=arr[1][i];}}FBstr.remove(FBstr.indexOf('}'),1);if(pOut==1){Serial.println("Sent to FireBase> "+FB_Out);}else if(pOut==2){
  Serial.print("Sent to FireBase> "+FB_Out);Serial.print(FBstr);}}MS[I_]=millis()+MSD_;}}

//WIFI MANAGER CODE    
void WM_AutoConnect(const char* ssid, const char* password) {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFiManager manager;
  pinMode(0, INPUT_PULLUP);
  Serial.println("Hold BOOT for 2.5 seconds to reset saved Wi-Fi.");
  const unsigned long startedAt = millis();
  unsigned long pressedAt = startedAt;
  while (millis() - startedAt < 5000) {
    const unsigned long now = millis();
    if (digitalRead(0) == HIGH) {
      pressedAt = now;
    } else if (now - pressedAt >= 2500) {
      manager.resetSettings();
      break;
    }
    delay(10);
  }
  manager.setConfigPortalTimeout(180);
  if (!manager.autoConnect(ssid, password)) {
    Serial.println("Wi-Fi setup timed out. Restarting.");
    ESP.restart();
  }
}
// LCD CODE
void LCD_Output() {
  if (LCD_MENU == 0) { lcd.clear(); //
    lcd.setCursor(0, 0);  lcd.print("S:   "); lcd.setCursor(10, 0);  lcd.print("Tur:    "); // lcd.setCursor(14, 0);  lcd.print("H:  ");
    lcd.setCursor(0, 1);  lcd.print("P:   "); lcd.setCursor(10, 1);  lcd.print("Tm:   "); // lcd.setCursor(14, 1);  lcd.print("M3:   ");
    lcd.setCursor(0, 2);  lcd.print("O:   ");// lcd.setCursor(7, 2);  lcd.print("U2:   ");  lcd.setCursor(14, 2);  lcd.print("U3:   ");
    lcd.setCursor(0, 3);  lcd.print("T:   ");
  }
}

void Init_An_Device(){static bool init_=0;if(!init_){for(int i=0;i<MxD_An_;i++){pinMode(An_Pin[i], INPUT);}init_=1;Serial.println("Init_An_Device");}}//

void Get_Analog_Average_wCal(int Val,uint8_t I_,uint32_t MS,int Min,int Max,float &ValO,uint32_t &Raw,int Low1,int Low2,int High1,int High2,bool pOut){ 
 static uint32_t ArrD[5][Mx_Av_];static unsigned long MS_[5];if(MS_[I_]<millis()){ int d_=Val;if(d_<Min||d_>Max){return;}
 for(int i=(Mx_Av_-1);i>0;i--){ArrD[I_][i]=ArrD[I_][i-1];} ArrD[I_][0]=d_;uint32_t sum=0;for(int i=0;i<Mx_Av_;i++){sum+=ArrD[I_][i];}
 Raw=(float)sum/Mx_Av_;ValO=Low1 == High1 ? NAN : map(Raw,Low1,High1,Low2,High2);MS_[I_]=millis()+MS;if(pOut)Serial.println(String(I_)+" Raw:"+String(Raw)+" CalVal: "+String(ValO));}}
 

// DS18B20 CODE -- TEMPERATURE SENSOR
void Get_DS18_Val(bool pOut){static OneWire oneWire(DS18_PIN);static DallasTemperature DS18_(&oneWire);static unsigned long MS;static bool init_=0;if(!init_){DS18_.begin();init_=1;}
  if(MS<millis()){DS18_.requestTemperatures();delay(50);const float temp=DS18_.getTempCByIndex(0);MyD_.DS18_TempC=temp == DEVICE_DISCONNECTED_C ? NAN : temp+MyS_.DS18_Offset_C;if(pOut){Serial.println(MyD_.DS18_TempC);}MS=millis()+1250;}}
  
//NEO GPS CODE
void Get_NEOGPS_Val(uint8_t Rx_,uint8_t Tx_,bool pOut){static NMEAGPS gps;static gps_fix fix; static uint8_t MS_;static NeoGPS::Location_t base(0.0, 0.0);static bool init_=false;if(!init_){
 GPS_SERIAL.begin(9600,SERIAL_8N1,Rx_,Tx_);init_=1;}while(gps.available(GPS_SERIAL)){fix=gps.read();MS_++;if(MS_>=3){MS_=0;if(fix.valid.location){MyD_.GPS_Lat_Cur=fix.latitude();
 MyD_.GPS_Lon_Cur=fix.longitude();unsigned long B_Lat=MyS_.GPS_Base_Lat*10000000,B_Lon=MyS_.GPS_Base_Lon*10000000;base.lat(B_Lat);base.lon(B_Lon);MyD_.GPS_DistVsBase=
 fix.location.DistanceKm(base);if(pOut){Serial.println("lat:"+String(MyD_.GPS_Lat_Cur,9)+" lon: "+String(MyD_.GPS_Lon_Cur,9)+" -DvB: "+String(MyD_.GPS_DistVsBase,3)+" ");}}}}}
    

//##LCD CODE DONT EDIT
bool LCD_LR[Mx_LCD_Str],LCD_B[Mx_LCD_Str];char LCD_Str[Mx_LCD_Str][15];uint8_t LCD_CS[Mx_LCD_Str],LCD_Row[Mx_LCD_Str];
void LCD_Update_Line(uint8_t C_S, uint8_t Row, bool LR_,const char* Str_, bool B_, int I_){strcpy((char *)LCD_Str[I_],Str_);LCD_CS[I_]=C_S;LCD_Row[I_]=Row;LCD_LR[I_]=LR_;LCD_B[I_]=B_;}
void LCD_LoopFunction(int M0,int M1,int M2,int M3){static unsigned long B_MS[Mx_LCD_Str];static char Str_[Mx_LCD_Str][15],StrOld[Mx_LCD_Str][15];static bool B_Stat[Mx_LCD_Str],init_=0;
  char NStr_[15];if(!init_){lcd.init();lcd.backlight();init_=1;}if(LCD_MS<millis()){LCD_MS=millis()+(M3*1000);LCD_Output();}for(int i=0;i<Mx_LCD_Str;i++){if(strlen(LCD_Str
  [i])<=0){continue;}strcpy((char *)Str_[i],String(LCD_Str[i]).c_str());if(B_MS[i]<millis()&&(!B_Stat[i]||!LCD_B[i])){uint8_t dif=0;if(strcmp(Str_[i],StrOld[i])!=0){if(strlen(StrOld[i])
  >strlen(Str_[i])){dif=strlen(StrOld[i])-strlen(Str_[i]);}memcpy(StrOld[i],Str_[i],strlen(Str_[i]));}memcpy(NStr_,Str_[i],strlen(Str_[i]));if(LCD_LR[i]){for(int j=0;j<dif;j++){strcpy((
  char *)Str_[i],String(String(Str_[i])+" ").c_str());}lcd.setCursor(LCD_CS[i],LCD_Row[i]);lcd.print(String(Str_[i]));}else{for(int j=0;j<dif;j++){strcpy((char *)Str_[i],String(" "+
  String(Str_[i])).c_str());}lcd.setCursor(1+LCD_CS[i]-strlen(Str_[i]),LCD_Row[i]);lcd.print(String(Str_[i]));}if(LCD_B[i]){B_MS[i]=millis()+M1;B_Stat[i]=1;}else{B_MS[i]=millis()+M0;}}
  else if(B_MS[i]<millis()&&B_Stat[i]&&LCD_B[i]){uint8_t dif=strlen(Str_[i]);strcpy((char *)NStr_,String("").c_str());if(LCD_LR[i]){for(int j=0;j<dif;j++){strcpy((char *)NStr_,String(
  String(NStr_)+" ").c_str());}lcd.setCursor(LCD_CS[i],LCD_Row[i]);lcd.print(String(NStr_));}else{for(int j=0;j<dif;j++){strcpy((char *)NStr_,String(String(NStr_)+" ").c_str());}
  lcd.setCursor(1+LCD_CS[i]-strlen(NStr_),LCD_Row[i]);lcd.print(String(NStr_));}B_MS[i]=millis()+M2;B_Stat[i]=0;}}}
