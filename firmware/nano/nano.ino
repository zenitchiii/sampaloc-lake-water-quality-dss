//SLAVE i2c Code
#include <Wire.h>
#define i2cSlaveAddress 8

#define pH_pin A0
#define DO_pin A1
#define TDS_pin A2
#define Bat_pin A3

//Analog CODE
const uint8_t MxD_An_ = 4,Mx_Av_ = 5;
uint16_t An_Pin[MxD_An_]={pH_pin,DO_pin,TDS_pin,Bat_pin};

typedef struct i2c_Data{
  int SystemStatus=0;
  uint32_t An_Raw[4];
};i2c_Data i2c_D_;

const int Relay[3]={7,6,8};

typedef struct DataS {
    int OffDur=1; //in sec
    int CheckDur=30;//
};DataS MyS_;

//EEPROM FUNCTION
#include <EEPROM.h>

//// ARDUINO
#include "SoftwareSerial.h"
SoftwareSerial mySerial(3, 2); // RX, TX

void setup() {  Serial.begin(115200);
//  EEPROM.put(0, MyS_);
  EEPROM.get(0, MyS_);
  mySerial.begin(115200);
  
  for(int i=0;i<3;i++){pinMode(Relay[i], OUTPUT);digitalWrite(Relay[i], HIGH);}
  i2c_init_Slave(i2cSlaveAddress); // i2c slave init -- no init for master
}

void SerialCom_Rcv(Stream *s,uint8_t I_,bool pOut){if(s->available()>1){char D[64];strcpy(D,s->readStringUntil('\n').c_str());if(pOut)Serial.println(D);Split_(String(D),I_,',',false);}}
void Split_(String DS,uint8_t I_,char d_,bool pOut){char S_DA[2][10][15];String DA_[10];DS.remove(DS.indexOf('\n'),1);DS.remove(DS.indexOf((char)13),1);int d_I=0;int d_I2=DS.indexOf(d_);
  while(d_I2!=-1){strcpy(S_DA[I_][d_I],DS.substring(0,d_I2).c_str());DA_[d_I]=S_DA[I_][d_I];DS=DS.substring(d_I2+1);d_I2=DS.indexOf(d_);d_I++;}DA_[d_I]=DS;strcpy(S_DA[I_][d_I],DS.c_str());
  if(pOut)for(int i=0;i<=d_I;i++){Serial.println("Data "+String(i)+":\t"+DA_[i]+" ");}
  
  if(DA_[0].equalsIgnoreCase("OffDur")){MyS_.OffDur=DA_[0].toInt();      Serial.println("UPDATE OffDur");}
  if(DA_[0].equalsIgnoreCase("CheckDur")){MyS_.CheckDur=DA_[0].toInt();      Serial.println("UPDATE CheckDur");}
  EEPROM.put(0, MyS_);
  }
  
unsigned long Stat_MS,mySerialSendMS;
int FunctionStat=0;
void loop() {
  SerialCom_Rcv(&Serial,0,true); 
  
  if(i2c_D_.SystemStatus==0){
    if(Stat_MS<millis() && FunctionStat==0){        
      for(int i=0;i<3;i++){digitalWrite(Relay[i], HIGH);}
      FunctionStat=1;Stat_MS=millis()+(MyS_.OffDur*1000);Serial.println("off");
      }
    else if(Stat_MS<millis() && FunctionStat==1){
      digitalWrite(Relay[0], LOW);Stat_MS=millis()+(MyS_.CheckDur*1000);FunctionStat=2;Serial.println("on");
      }  
   else if(Stat_MS>millis() && FunctionStat==2){
//      Serial.println("test 0");
      Get_Analog_Average(0,50,0,1048,i2c_D_.An_Raw[0],false); 
      } 
    else if(FunctionStat==2 && Stat_MS<millis()){
       Serial.println("done 1");FunctionStat=0;i2c_D_.SystemStatus=1;
      }  
    }
  else if(i2c_D_.SystemStatus==1){
    if(Stat_MS<millis() && FunctionStat==0){        
      for(int i=0;i<3;i++){digitalWrite(Relay[i], HIGH);}
      FunctionStat=1;Stat_MS=millis()+(MyS_.OffDur*1000);Serial.println("off");
      }
    else if(Stat_MS<millis() && FunctionStat==1){
      digitalWrite(Relay[1], LOW);Stat_MS=millis()+(MyS_.CheckDur*1000);FunctionStat=2;Serial.println("on");
      }  
    else if(Stat_MS>millis() && FunctionStat==2){
//      Serial.println("test 1");
      Get_Analog_Average(1,50,0,1048,i2c_D_.An_Raw[1],false);
      } 
    else if(FunctionStat==2 && Stat_MS<millis()){
       Serial.println("done 1");FunctionStat=0;i2c_D_.SystemStatus=2;
      }
    }
  else if(i2c_D_.SystemStatus==2){
    if(Stat_MS<millis() && FunctionStat==0){        
      for(int i=0;i<3;i++){digitalWrite(Relay[i], HIGH);}
      FunctionStat=1;Stat_MS=millis()+(MyS_.OffDur*1000);Serial.println("off");
      }
    else if(Stat_MS<millis() && FunctionStat==1){
      digitalWrite(Relay[2], LOW);Stat_MS=millis()+(MyS_.CheckDur*1000);FunctionStat=2;Serial.println("on");
      }  
    else if(Stat_MS>millis() && FunctionStat==2){
//      Serial.println("test 2");
      Get_Analog_Average(2,50,0,1048,i2c_D_.An_Raw[2],true);
      } 
    else if(FunctionStat==2 && Stat_MS<millis()){
       Serial.println("done 2");FunctionStat=0;i2c_D_.SystemStatus=0;
      }
    }
  if(mySerialSendMS<millis()){
    mySerial.println(String(i2c_D_.SystemStatus)+","+String(i2c_D_.An_Raw[0])+","+String(i2c_D_.An_Raw[1])+","+String(i2c_D_.An_Raw[2])+","+String(i2c_D_.An_Raw[3])+",");
    if(1)Serial.println(String(i2c_D_.SystemStatus)+","+String(i2c_D_.An_Raw[0])+","+String(i2c_D_.An_Raw[1])+","+String(i2c_D_.An_Raw[2])+","+String(i2c_D_.An_Raw[3])+",");
    mySerialSendMS=millis()+450;
    }  
  Get_Analog_Average(3,50,0,1048,i2c_D_.An_Raw[3],false);  
}

//i2c SLAVE CODE
void i2c_Slave_Rcv(int byteCount) {while (Wire.available()<sizeof(i2c_D_)){Wire.readBytes((uint8_t*)&i2c_D_, sizeof(i2c_D_));
  Serial.println(String(i2c_D_.SystemStatus)+" "+String(i2c_D_.An_Raw[0])+" "+String(i2c_D_.An_Raw[1])+" "+String(i2c_D_.An_Raw[2])+" ");
  }

 Serial.println(String(i2c_D_.SystemStatus)+" "+String(i2c_D_.SystemStatus)+" "+String(i2c_D_.SystemStatus)+" ");}
void i2c_init_Slave(int Ad_){ Wire.begin(Ad_);Wire.onReceive(i2c_Slave_Rcv);Wire.onRequest(i2c_Slave_Rqst);}void i2c_Slave_Rqst(){
  Serial.println(String(i2c_D_.SystemStatus)+" "+String(i2c_D_.An_Raw[0])+" "+String(i2c_D_.An_Raw[1])+" "+String(i2c_D_.An_Raw[2])+" ");
  Wire.write((uint8_t*)&i2c_D_, sizeof(i2c_D_));
  Serial.println("rqst done");} 
  
void Init_An_Device(){static bool init_=0;if(!init_){for(int i=0;i<MxD_An_;i++){pinMode(An_Pin[i], INPUT);}init_=1;Serial.println("Init_An_Device");}}//
void Get_Analog_Average(uint8_t I_,uint32_t MS,int Min,int Max,uint32_t &Raw,bool pOut){ static int ArrD[MxD_An_][Mx_Av_]; Init_An_Device();static unsigned long MS_[MxD_An_];
  if(MS_[I_]<millis()){ int d_=analogRead(An_Pin[I_]);if(d_<Min||d_>Max){return;}for(int i=(Mx_Av_-1);i>0;i--){ArrD[I_][i]=ArrD[I_][i-1];} ArrD[I_][0]=d_;uint32_t sum=0;
  for(int i=0;i<Mx_Av_;i++){sum+=ArrD[I_][i];}Raw=(float)sum/Mx_Av_;MS_[I_]=millis()+MS;if(pOut)Serial.println(String(I_)+" Raw:"+String(Raw));}}
