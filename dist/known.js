// Modular 1.0.1 read-only WebHID battery expansion for BatteryPeek Web. GPL-3.0-or-later.
// Every entry requires an exact VID/PID, verified collection signature, report layout and response check.
import {level,report,size,matches55} from './protocols.js';

const off={off:true};
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
const xor=a=>a.reduce((x,y)=>x^y,0);
const le=(r,i)=>r[i]+256*r[i+1];
const starts=(r,a)=>a.every((n,i)=>r[i]===n);
const len=(c,k,id)=>{const r=report(c,k,id);return r?size(r):0;};
const has=(cs,page,u,fn)=>cs.find(c=>c.usagePage===page&&(u==null||c.usage===u)&&fn(c));
const neutral=(name,fallback)=>{
  const s=(name||'').trim();
  return !s||/^(?:usb )?(?:2\.4g )?(?:wireless )?(?:receiver|dongle|device|gaming mouse|gaming keyboard|gaming ms|2\.4g wireless device)$/i.test(s)?fallback:s;
};

// Exported tables for engineering inventory, tests and multi-interface detection (never rendered as UI catalog).
export const arbiterTable=[
  [0x0009,'Arbiter Studio Akitsu',1],[0x000a,'Arbiter Studio Akitsu',0],
  [0x0038,'Arbiter Studio Akitsu 3950',1],[0x0039,'Arbiter Studio Akitsu 3950',0],
  [0x0066,'Arbiter Studio Akitsu Medium',1],[0x0067,'Arbiter Studio Akitsu Medium',0]
];
export const sprimeTable=[
  [0xac11,1],[0xac12,1],[0xac13,1],[0xac1c,0],[0xad8c,0]
];
export const bsV3xTable=[
  [0x057c,1,0],[0x057d,0,0],[0x0a54,1,1],[0x0a5b,0,1]
];
export const knownRows=[
  [0x35bb,0xd018,'compx',"HECATE G3M Ultra",1],
  [0x35bb,0xd012,'compx',"HECATE G5M Pro",1],
  [0x35bb,0xd016,'compx',"HECATE G5M Ultra",1],
  [0x35bb,0xd010,'compx',"HECATE G2M Pro",1],
  [0x379a,0x3907,'compx',"HATOR Pulsar 3",0],
  [0x379a,0x3906,'compx',"HATOR Pulsar 3",0],
  [0x379a,0x3930,'compx',"HATOR Pulsar 4",0],
  [0x379a,0x0cef,'compx',"HATOR Quasar 3",0],
  [0x379a,0x3331,'compx',"HATOR Quasar 3S Pro",0],
  [0x379a,0xa202,'compx',"HELLYBERRY HM47",0],
  [0x260d,0x1257,'compx',"DAREU AE7",0],
  [0x260d,0x1118,'compx',"DAREU A950G",0],
  [0x260d,0x1112,'compx',"DAREU A950 Pro",0],
  [0x260d,0x1334,'compx',"DAREU A950 WING",0],
  [0x260d,0x1227,'compx',"",0],
  [0x260d,0x1219,'compx',"",0],
  [0x260d,0x1288,'compx',"",0],
  [0x260d,0x1108,'compx',"",0],
  [0x35bb,0xd011,'compx',"HECATE G2M Pro",0],
  [0x35bb,0xd013,'compx',"HECATE G5M Pro",0],
  [0x35bb,0xd017,'compx',"HECATE G5M Ultra",0],
  [0x3299,0x00a6,'compx',"ENDORFY LIV Plus Wireless",0],
  [0x3738,0x00b1,'compx',"ENDORFY LIV Wireless",0],
  [0x3738,0x00b2,'compx',"ENDORFY LIV Wireless",0],
  [0x25aa,0x400f,'compx',"Philips Evnia mouse",0],
  [0x35bb,0xd019,'compx',"HECATE G3M Ultra",0],
  [0x373b,0x124c,'bitmouse',"VXE R1 NK",1],
  [0x373b,0x1290,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1291,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x12d1,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x12ea,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1302,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1315,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1332,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x133e,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1346,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1347,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1348,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x134b,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x1375,'bitmouse',"ATK / VXE mouse",0],
  [0x373b,0x11db,'bitmouse_cable',"ATK A9 Pro Max 2.0 NK",1],
  [0x373b,0x1264,'bitmouse_cable',"ATK A9 Pro Max 2.0 NK",1],
  [0x373b,0x1224,'bitmouse_cable',"ATK A9 Plus 2.0 NK",1],
  [0x373b,0x1263,'bitmouse_cable',"ATK A9 Plus 2.0 NK",1],
  [0x373b,0x1223,'bitmouse_cable',"ATK A9 2.0 NK",1],
  [0x373b,0x1305,'bitmouse_cable',"ATK A9 3.0 NK",1],
  [0x373b,0x1312,'bitmouse_cable',"ATK Phantom Ultimate",1],
  [0x373b,0x12dc,'bitmouse_cable',"VXE R1 SE+",1],
  [0x373b,0x1211,'bitmouse_cable',"ATK A9 Ultimate 3.0",1],
  [0x373b,0x1213,'bitmouse_cable',"VXE V3 NK",1],
  [0x373b,0x1214,'bitmouse_cable',"VXE V3 Pro NK",1],
  [0x373b,0x1215,'bitmouse_cable',"VXE V3 Plus",1],
  [0x373b,0x1222,'bitmouse_cable',"ATK A9 SE NK",1],
  [0x373b,0x123a,'bitmouse_cable',"ATK Ghost Ultimate",1],
  [0x373b,0x124d,'bitmouse_cable',"VXE R1 S NK",1],
  [0x373b,0x1251,'bitmouse_cable',"ATK A9 Mini+",1],
  [0x373b,0x1268,'bitmouse_cable',"ATK A9 Mini",1],
  [0x373b,0x127b,'bitmouse_cable',"VXE V3 Pro Max",1],
  [0x373b,0x1287,'bitmouse_cable',"ATK A9 Ultimate+",1],
  [0x373b,0x1288,'bitmouse_cable',"ATK A9 Air+",1],
  [0x373b,0x128f,'bitmouse_cable',"ATK A9 Ultra Max 2.0+",1],
  [0x373b,0x1299,'bitmouse_cable',"ATK X1 SE Nearlink",1],
  [0x373b,0x129a,'bitmouse_cable',"VXE R1 Pro Max 2.0 NK",1],
  [0x373b,0x129e,'bitmouse_cable',"ATK Zero+",1],
  [0x373b,0x12a3,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x12b1,'bitmouse_cable',"VXE R2 SE NK",1],
  [0x373b,0x12ce,'bitmouse_cable',"ATK Phantom Ultimate",1],
  [0x373b,0x12d0,'bitmouse_cable',"ATK A9 NB Ultra",1],
  [0x373b,0x12d2,'bitmouse_cable',"VXE V3 NK",1],
  [0x373b,0x12d8,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x12d9,'bitmouse_cable',"ATK X1 Ultimate 2.0+",1],
  [0x373b,0x12de,'bitmouse_cable',"ATK X1 Ultra Max 2.0+ Tri-Mode",1],
  [0x373b,0x12e1,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x12e3,'bitmouse_cable',"ATK U2 Plus NK",1],
  [0x373b,0x12ec,'bitmouse_cable',"ATK X1 Air+",1],
  [0x373b,0x12f1,'bitmouse_cable',"ATK A9 Ultimate+",1],
  [0x373b,0x1300,'bitmouse_cable',"ATK A9 Plus NK",1],
  [0x373b,0x1301,'bitmouse_cable',"ATK A9 Pro Max 2.0 NK",1],
  [0x373b,0x1304,'bitmouse_cable',"ATK F1 V3 Ultimate+",1],
  [0x373b,0x1306,'bitmouse_cable',"VXE V3 Pro NK",1],
  [0x373b,0x1307,'bitmouse_cable',"ATK F1 V3 Ultra Max",1],
  [0x373b,0x1308,'bitmouse_cable',"ATK F1 V3 Ultimate+",1],
  [0x373b,0x130b,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x130e,'bitmouse_cable',"ATK X1 SE NK",1],
  [0x373b,0x130f,'bitmouse_cable',"ATK A9 SE 3.0 NK",1],
  [0x373b,0x1310,'bitmouse_cable',"VXE R1 S NK",1],
  [0x373b,0x1311,'bitmouse_cable',"VXE R1 NK",1],
  [0x373b,0x1314,'bitmouse_cable',"ATK A9 Ultimate",1],
  [0x373b,0x1324,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1325,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1326,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1331,'bitmouse_cable',"ATK Zero+ Gengar Edition",1],
  [0x373b,0x1337,'bitmouse_cable',"ATK A9 Plus 3.0 NK",1],
  [0x373b,0x1338,'bitmouse_cable',"ATK A9 Pro Max 3.0 NK",1],
  [0x373b,0x133c,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x133d,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1343,'bitmouse_cable',"ATK A9 Air",1],
  [0x373b,0x1344,'bitmouse_cable',"ATK F1 V3 Ultimate",1],
  [0x373b,0x1345,'bitmouse_cable',"ATK F1 V3 Ultimate+",1],
  [0x373b,0x134c,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x134d,'bitmouse_cable',"ATK A9 SE 3.0 NK",1],
  [0x373b,0x134e,'bitmouse_cable',"ATK A9 3.0 NK",1],
  [0x373b,0x134f,'bitmouse_cable',"ATK A9 Plus 3.0 NK",1],
  [0x373b,0x1350,'bitmouse_cable',"ATK A9 Pro Max 3.0 NK",1],
  [0x373b,0x1357,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x135a,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x135b,'bitmouse_cable',"VXE R1 S NK",1],
  [0x373b,0x135c,'bitmouse_cable',"VXE R1 NK",1],
  [0x373b,0x135d,'bitmouse_cable',"VXE V3 NK",1],
  [0x373b,0x135e,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1366,'bitmouse_cable',"VXE V3 Silent NK",1],
  [0x373b,0x1367,'bitmouse_cable',"VXE V3 Pro Silent NK",1],
  [0x373b,0x1368,'bitmouse_cable',"VXE R1 SE+",1],
  [0x373b,0x1369,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1371,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1372,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1374,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x1376,'bitmouse_cable',"ATK X1 V3 SE NK",1],
  [0x373b,0x137e,'bitmouse_cable',"ATK Phantom Ultimate",1],
  [0x373b,0x1385,'bitmouse_cable',"ATK mouse",1],
  [0x373b,0x112d,'holtek',"ATK A9 Pro",1],
  [0x373b,0x10ec,'holtek',"ATK U2 Pro",1],
  [0x373b,0x10d8,'holtek',"ATK X1",1],
  [0x046a,0x0133,'holtek',"CHERRY MW 5500",0],
  [0x2022,0x2867,'drivercore',"Thunderobot ML903",1],
  [0x3662,0x2004,'drivercore',"Pwnage StormBreaker",0],
  [0x3662,0x2006,'drivercore',"Pwnage Trinity CF",0],
  [0x2022,0x2865,'drivercore',"Thunderobot ML903",0],
  [0x2022,0x2869,'drivercore',"Thunderobot ML903",0],
  [0x2023,0xf024,'drivercore',"MCHOSE AX5",0],
  [0x2023,0xf006,'drivercore',"Darmoshark 4K dock mouse",0],
  [0x2023,0xf038,'drivercore',"Noir M2 Pro",0],
  [0x35ab,0x0004,'drivercore',"",0],
  [0x35ab,0x0005,'drivercore',"",0],
  [0x3842,0x2402,'drivercore',"EVGA X20",0],
  [0x3973,0x0210,'drivercore_near',"Thunderobot X7s Pro",0],
  [0x3973,0x0211,'drivercore_near',"Thunderobot X7s Pro",0],
  [0x3973,0x0214,'drivercore_near',"Thunderobot X7s Ultra",0],
  [0x3973,0x0215,'drivercore_near',"Thunderobot X7s Ultra",0],
  [0x1915,0x07a3,'launcher',"WAIZOWL OGM Cloud XS",0],
  [0x1915,0x073a,'launcher',"Darmoshark M3 Pro Max",0],
  [0x1915,0x073e,'launcher',"Darmoshark M3 Micro Pro",0],
  [0x1915,0x0809,'launcher',"Darmoshark M3 Micro V2",0],
  [0x1915,0x0810,'launcher',"Beast One Pro",0],
  [0x1915,0x074e,'launcher',"HM420",0],
  [0x1915,0x0724,'launcher',"Lethal Gaming Gear LA-1",0],
  [0x1915,0x3301,'launcher',"TRIAINA 8K",0],
  [0x0db0,0xe52e,'launcher',"MSI VERSA WIRELESS MLG",0],
  [0x7768,0x642c,'icarus',"Inphic IN9 SLE",0],
  [0x12d1,0x10e5,'icarus',"",0],
  [0x12d1,0x10e3,'icarus',"HUAWEI Mouse HH26K",0],
  [0x32c2,0x0012,'raigor',"",0],
  [0x32c2,0x0025,'raigor',"",0],
  [0x32c2,0xff00,'raigor',"",0],
  [0x1ea7,0x0169,'raigor',"",0],
  [0x1ea7,0x0067,'raigor',"",0],
  [0x1ea7,0x0002,'raigor',"",0],
  [0x276d,0x1101,'raigor',"HyeKu keyboard",0],
  [0x276d,0x3507,'raigor',"HP Engineer 1",0],
  [0x276d,0x2068,'raigor',"Vandrox Rush",0],
  [0x276d,0x1902,'raigor',"Rexus QZ10",0],
  [0x276d,0x3501,'raigor',"",0],
  [0x09da,0x0025,'raigor',"",0],
  [0x2b89,0x6209,'raigor',"UGREEN MU006",0],
  [0x2b89,0x0912,'raigor',"",0],
  [0x2b89,0x6206,'raigor',"",0],
  [0x03f0,0x6341,'raigor',"HP 330 combo",0],
  [0x03f0,0x6241,'raigor',"",0],
  [0x03f0,0x0066,'raigor',"HP M290",0],
  [0x145f,0x0326,'raigor',"Trust GXT 929 HELOX",0],
  [0x145f,0x0343,'raigor',"Trust VAIYA Keyboard",0],
  [0x1956,0x3005,'raigor',"",0],
  [0x17ef,0x6242,'raigor',"Lenovo KN210",0],
  [0x046a,0xc124,'raigor',"CHERRY MW 2300",0],
  [0x056e,0x10ad,'raigor',"ELECOM Silent Keyboard",0],
  [0x056e,0x01c8,'raigor',"ELECOM Precisionist",0],
  [0x3285,0x0f04,'raigor',"Nacon GM-190",0],
  [0x3938,0x1283,'raigor',"",0],
  [0x3044,0xeac6,'raigor',"",0],
  [0x2717,0x5023,'raigor',"",0],
  [0x339b,0x4702,'raigor',"",0],
  [0x248a,0xff4b,'telink',"RAKK Kaptan",0],
  [0x258a,0x002e,'sinowealth',"HATOR Pulsar",0],
  [0x258a,0x009a,'sinowealth',"Lenovo Legion M500",0],
  [0x17ef,0x617e,'sinowealth',"Lenovo Legion M5",0],
  [0x17ef,0x618b,'sinowealth',"Lenovo Legion M5 Pro",0],
  [0x17ef,0x6166,'sinowealth',"Lenovo Legion M7",0],
  [0x145f,0x0320,'sinowealth',"Trust REDEX V2",0],
  [0x369b,0x0043,'nearlink',"Machenike L8 Max",1],
  [0x369b,0x0014,'nearlink',"L8 Max 8K",0],
  [0x369b,0x0023,'nearlink',"Thunderobot ML903",0],
  [0x369b,0x0044,'nearlink',"L8 Max",0],
  [0x369b,0x0144,'nearlink',"L8 Max",0],
  [0x369b,0x00b3,'nearlink',"Metapanda P1",0],
  [0x369b,0x0184,'nearlink',"IQUNIX Q101 MS",0],
  [0x369b,0x0304,'nearlink',"BlackShark mouse",0],
  [0x24ae,0x186a,'nearlink',"Rapoo NearLink mouse",0],
  [0x12d1,0x10d8,'nearlink',"HUAWEI Mouse CD26-R",0],
  [0x3973,0x0213,'nearlink',"Thunderobot X7s Pro Max",0],
  [0xa8a9,0x2222,'nearlink',"",0],
  [0x369b,0x0123,'nearlink',"Machenike L8 Max",0],
  [0x369b,0x00f3,'nearlink',"Thunderobot ML9 mini",0],
  [0x369b,0x0114,'nearlink',"Thunderobot ML9 mini",0],
  [0x3973,0x0212,'nearlink',"Thunderobot X7s Pro Max",0],
  [0x25aa,0x2010,'yjx',"Philips Evnia mouse",0],
  [0x04e8,0x7021,'yjx',"Armaggeddon GMK-100",0],
  [0xa8a6,0x3353,'yjx',"Firewing K81",0],
  [0xa8a8,0x3355,'yjx',"",0],
  [0x1209,0x3a88,'yjx',"EXX 8K mouse",0],
  [0x1209,0x5a87,'yjx',"EWEADN 8K mouse",0],
  [0x320f,0x226d,'evision_mouse',"Delux M900 Pro+",1],
  [0x320f,0x225a,'evision_mouse',"Delux M800/M600 Ultra",1],
  [0x320f,0x2271,'evision_mouse',"Delux M700 Pro+",1],
  [0x320f,0x2289,'evision_mouse',"Delux M800 Ultra",1],
  [0x320f,0x225b,'evision_mouse',"",0],
  [0x320f,0x228a,'evision_mouse',"Delux M700 Pro+",0],
  [0x320f,0x2260,'evision_mouse',"",0],
  [0x320f,0x2284,'evision_mouse',"L8 Max",0],
  [0x320f,0x225f,'evision_mouse',"L8 Max",0],
  [0x320f,0x2261,'evision_mouse',"",0],
  [0x320f,0x227c,'evision_mouse',"",0],
  [0x320f,0x222f,'evision_mouse',"",0],
  [0x320f,0x2298,'evision_mouse',"Kondor SG7",0],
  [0x320f,0x22b5,'evision_mouse',"CB Umbra",0],
  [0x320f,0x22af,'evision_mouse',"",0],
  [0x320f,0x2275,'evision_mouse',"AJAZZ AJ199 Pro",0],
  [0x17ef,0x6197,'evision_mouse',"Lenovo Legion M410",0],
  [0x17ef,0x6198,'evision_mouse',"Lenovo Legion M410",0],
  [0x17ef,0x627f,'evision_mouse',"Lenovo Legion M220",0],
  [0x320f,0x22b6,'evision_mouse',"AULA X9 Ultra",0],
  [0x38ee,0x000d,'evision_mouse',"",0],
  [0x12d1,0x10d1,'evision_mouse',"HUAWEI Mouse CD26 SE",0],
  [0x320f,0x221d,'evision_mouse',"Delux M618XSD",0],
  [0x320f,0x7065,'hecate_mouse',"HECATE mouse",0],
  [0x320f,0x7063,'hecate_mouse',"HECATE mouse",0],
  [0x320f,0x7067,'hecate_mouse',"HECATE G4K",0],
  [0x35bb,0xd00b,'hecate_mouse',"HECATE G5M Pro",0],
  [0x35bb,0xd00f,'hecate_mouse',"HECATE RX01",0],
  [0x320f,0x7062,'hecate_mouse',"HECATE G3M Pro",0],
  [0x320f,0x706a,'hecate_mouse',"HECATE G3M Pro",0],
  [0x320f,0x706f,'hecate_mouse',"HECATE G3M Pro",0],
  [0x320f,0x7064,'hecate_mouse',"HECATE G4M Pro",0],
  [0x36f9,0xaa10,'crociris',"CROCIRIS X7",1],
  [0x36f9,0xaa21,'crociris',"CROCIRIS X7S",1],
  [0x36f9,0xaa23,'crociris',"CROCIRIS X7 Pro Max",1],
  [0x36f9,0xaa25,'crociris',"CROCIRIS X7 Ultra Max",1],
  [0x36f9,0xaa22,'crociris',"CROCIRIS X7S",0],
  [0x395a,0x0003,'scyrox',"SCYROX V12L",1],
  [0x395a,0x0005,'scyrox',"SCYROX V12M",1],
  [0x395a,0x0007,'scyrox',"SCYROX V12L Ultra",1],
  [0x395a,0x0009,'scyrox',"SCYROX V12M Ultra",1],
  [0x395a,0x000b,'scyrox',"SCYROX V6S",1],
  [0x395a,0x000d,'scyrox',"SCYROX V8s",1],
  [0x395a,0x000f,'scyrox',"SCYROX V10",1],
  [0x395a,0x0011,'scyrox',"SCYROX LX08",1],
  [0x395a,0x0004,'scyrox',"SCYROX V12L",0],
  [0x395a,0x0008,'scyrox',"SCYROX V12L Ultra",0],
  [0x395a,0x000c,'scyrox',"SCYROX V6S",0],
  [0x395a,0x000e,'scyrox',"SCYROX V8s",0],
  [0x395a,0x0010,'scyrox',"SCYROX V10",0],
  [0x395a,0x0012,'scyrox',"SCYROX LX08",0],
  [0x17ef,0x61af,'delux_m800',"Lenovo Legion M6X",0],
  [0x17ef,0x61b7,'delux_m800',"Lenovo Legion M6X Pro",0],
  [0x17ef,0x61b8,'delux_m800',"Lenovo Legion M6X Pro",0],
  [0x17ef,0x61e7,'semico_mouse',"Lenovo MK9 Pro",0],
  [0x3738,0x00bd,'evision',"ENDORFY Celeris 1800",0],
  [0x3738,0x00c1,'evision',"ENDORFY Thock V2 TKL Wireless",0],
  [0x3738,0x00c3,'evision',"ENDORFY Thock V2 Compact Wireless",0],
  [0x3738,0x00c7,'evision',"ENDORFY Thock V2 Wireless",0],
  [0x320f,0x511c,'evision',"",0],
  [0x320f,0x22aa,'evision',"",0],
  [0x320f,0x5152,'evision',"",0],
  [0x320f,0x50bd,'evision',"FL ESPORTS CMK NX108",0],
  [0x320f,0x50c1,'evision',"",0],
  [0x320f,0x50a0,'evision',"",0],
  [0x320f,0x50e5,'evision',"",0],
  [0x320f,0x5125,'evision',"",0],
  [0x3783,0x9001,'evision',"",0],
  [0x3233,0x0018,'evision',"Ducky One X",0],
  [0x3233,0x001a,'evision',"Ducky One X",0],
  [0x3233,0x001c,'evision',"Ducky One X Mini",0],
  [0x379a,0x0903,'evision',"HATOR Icefall Mecha TKL",0],
  [0x17ef,0x614b,'evision',"Lenovo Legion K7",0],
  [0x17ef,0x61a2,'evision',"Lenovo XiaoXin K5 Pro",0],
  [0x2717,0x50a9,'evision',"Xiaomi MK71 Pro",0],
  [0x24ae,0x407b,'evision',"Rapoo V500Pro",0],
  [0x373b,0x1028,'evision_atk',"VGN S87",1],
  [0x320f,0x22fb,'evision_atk',"",0],
  [0x320f,0x22fc,'evision_atk',"",0],
  [0x320f,0x22fd,'evision_atk',"",0],
  [0x320f,0x22fe,'evision_atk',"",0],
  [0x373b,0x1029,'evision_atk',"VGN S87",0],
  [0x1a2c,0xa047,'semico',"",0],
  [0x1a2c,0x8ff0,'semico',"",0],
  [0x35bb,0xa23e,'hecate',"HECATE G5 Max V2",1],
  [0x35bb,0xa229,'hecate',"HECATE G5 Max",1],
  [0x35bb,0xa22c,'hecate',"HECATE G4 Max",1],
  [0x35bb,0xa225,'hecate',"HECATE G3 Max",1],
  [0x35bb,0xa22a,'hecate',"HECATE G3 Max",1],
  [0x35bb,0xa21f,'hecate',"HECATE G3",1],
  [0x35bb,0xa238,'hecate',"HECATE G2 Max",1],
  [0x35bb,0xa232,'hecate',"HECATE V5 Max",1],
  [0x35bb,0xa234,'hecate',"HECATE V3 Max",1],
  [0x35bb,0xa249,'hecate',"HECATE G2 Max",1],
  [0x35bb,0xa008,'hecate',"HECATE G5",0],
  [0x35bb,0xa22b,'hecate',"HECATE G3 Max",0],
  [0x35bb,0xa22d,'hecate',"HECATE G4 Max",0],
  [0x35bb,0xa239,'hecate',"HECATE G2 Max",0],
  [0x35bb,0xa213,'hecate',"HECATE AIR 3",0],
  [0x35bb,0xa217,'hecate',"HECATE GX03 Ultra",0],
  [0x35bb,0xa220,'hecate',"HECATE G3",0],
  [0x35bb,0xa221,'hecate',"HECATE GX05 Master",0],
  [0x35bb,0xa250,'hecate',"HECATE SX50",0],
  [0x35bb,0xa23f,'hecate',"HECATE G5 Max V2",0],
  [0x35bb,0xa233,'hecate',"HECATE V5 Max",0],
  [0x35bb,0xa235,'hecate',"HECATE V3 Max",0],
  [0x35bb,0xa24a,'hecate',"HECATE G2 Max",0],
  [0x35bb,0xa22f,'hecate',"HECATE GX07 Ultra",0],
  [0x36f9,0xf009,'xiberia',"CROCIRIS T7 GT",0],
  [0x36f9,0xf027,'xiberia',"XIBERIA K03S V2 Pro",0],
  [0x36f9,0xc004,'xiberia',"XIBERIA DM01 Max",0],
  [0x36f9,0xc006,'xiberia',"XIBERIA WG600S",0],
  [0x36f9,0xc007,'xiberia',"XIBERIA WG800",0],
  [0x36f9,0xc009,'xiberia',"XIBERIA K03S",0],
  [0x36f9,0xc010,'xiberia',"XIBERIA K03S",0],
  [0x36f9,0xd009,'xiberia',"XIBERIA WG550",0]
];

let rowMap, idSet;
function mapOf(){
  if(!rowMap){
    rowMap=new Map();
    for(const r of knownRows)rowMap.set((r[0]<<16)|r[1],r);
  }
  return rowMap;
}
export function hasKnownId(v,p){
  if(!idSet){
    idSet=new Set(knownRows.map(r=>(r[0]<<16)|r[1]));
    for(const [pid] of arbiterTable)idSet.add((0x373e<<16)|pid);
    for(const [pid] of sprimeTable)idSet.add((0x1915<<16)|pid);
    for(const [pid] of bsV3xTable)idSet.add((0x1532<<16)|pid);
    for(const k of [(0x1038<<16)|0x2244,(0x36f9<<16)|0xc001,(0x0bda<<16)|0x4762])idSet.add(k);
  }
  return idSet.has((v<<16)|p);
}

export function known(d,cs){
  const {vendorId:v,productId:p}=d;

  // 1. Arbiter Studio Akitsu (373E:0009/000A, 0038/0039, 0066/0067): FFFF:0000 feature 0 (64B).
  if(v===0x373e){
    const arb=arbiterTable.find(x=>x[0]===p);
    if(arb&&has(cs,0xffff,null,c=>len(c,'feature',0)===64)){
      const [,name,cable]=arb;
      return {driver:'arbiter',name,kind:'mouse',via:cable?'cable':'radio',pair:'arbiter-'+name,read:async io=>{
        await io.set(0,[0,0,2,2,0,0x83]);
        for(let i=0;i<3;i++){
          await io.pause(i?60:100);
          const r=await io.get(0);
          if(r.length>=8&&r[3]===2&&r[5]===0x83){
            if(r[0]===0xa0)return off;
            if((r[0]===0xa1||r[0]===0xa2)&&r[7]<=100)return !cable&&!r[7]?off:level(r[7],r[6]===1);
          }
        }
      }};
    }
  }

  // 2. Sprime PM1 (1915:AC11/AC12/AC13 cable, AC1C/AD8C receiver; bootloader AC0B excluded): FFA0:0001 feature 5 (>=31B).
  if(v===0x1915){
    const sp=sprimeTable.find(x=>x[0]===p);
    if(sp&&has(cs,0xffa0,1,c=>len(c,'feature',5)>=31)){
      const cable=!!sp[1];
      return {driver:'sprime',name:'Sprime PM1',kind:'mouse',via:cable?'cable':'radio',pair:'sprime-pm1',read:async io=>{
        const req=new Uint8Array(31);req[0]=0x15;req[3]=1;
        for(let i=0;i<3;i++){
          if(i)await io.pause(90);
          await io.set(5,req);await io.pause(15);
          const r=await io.get(5);
          if(r.length>=12&&r[0]===0x15&&r[8]<=100){
            const full=r[10]!==0,online=cable||r[11]!==0;
            if(!online)return off;
            return {...level(full?100:r[8],r[9]!==0&&!full),full};
          }
        }
      }};
    }
  }

  // 3. Razer BlackShark V3 X & Xbox (1532:057C/057D/0A54/0A5B): feature 0x07 (63/64B), 300s protected interval.
  if(v===0x1532){
    const bs=bsV3xTable.find(x=>x[0]===p);
    if(bs){
      const [,cable,xbox]=bs;
      const ok=xbox?has(cs,0xff82,1,c=>[63,64].includes(len(c,'feature',7))):cs.some(c=>[63,64].includes(len(c,'feature',7)));
      if(ok){
        let tx=0x40;
        const ask=async(io,cmd)=>{
          tx=xbox?(tx%31)+1:((tx+1)&255)||1;
          const req=new Uint8Array(63);
          req[1]=tx;req[5]=xbox?1:2;req[6]=7;req[7]=cmd;if(xbox)req[8]=2;
          req[61]=xor(req.subarray(2,xbox?61:60));
          await io.set(7,req);
          for(let i=0;i<(xbox?6:2);i++){
            await io.pause(xbox?30:60);
            const r=await io.get(7);
            if(r.length>=62&&r[1]===tx&&r[6]===7&&r[7]===cmd&&r[5]>=2){
              if(xbox)return r[0]===2?r[9]:undefined;
              if(r[0]===2||r[0]===1)return r[9];
            }
          }
        };
        return {driver:'blackshark_v3x',name:xbox?'Razer BlackShark V3 X for Xbox':'Razer BlackShark V3 X',kind:'headset',
          via:cable?'cable':'radio',interval:300000,read:async io=>{
            const pct=await ask(io,0x80);
            if(pct==null||pct>100)return;
            const ch=xbox?null:(await ask(io,0x84))===1;
            return level(pct,ch);
          }};
      }
    }
  }

  // 4. SteelSeries Arctis Nova Elite (1038:2244): FFC0/FFxx report 01 B0 + pushed 07 B7/B5.
  if(v===0x1038&&p===0x2244&&cs.some(c=>c.usagePage>=0xff00&&[63,64].includes(len(c,'output',1))&&[63,64].includes(len(c,'input',1)))){
    const parse=r=>{
      if(r.length>=16&&r[0]===1&&r[1]===0xb0){
        if(r[14]===1)return off;
        if(r[6]<=100)return level(r[6],r[15]===2||r[14]===2);
      }
      if(r.length>=5&&r[0]===7&&r[1]===0xb7&&r[2]<=100)return level(r[2],r[4]===2);
      if(r.length>=5&&r[0]===7&&r[1]===0xb5&&r[4]===1)return off;
    };
    return {driver:'steelseries_elite',name:'SteelSeries Arctis Nova Elite',kind:'headset',via:'radio',
      ids:[1,7],replyIds:[1,7],input:parse,read:io=>io.ask([1,0xb0],parse,1000)};
  }

  // 5. XIBERIA K03S C001 (36F9:C001): FF90:0001 report 55 (63/64B or Windows HidP empty/0 caps).
  if(v===0x36f9&&p===0xc001){
    const c=cs.find(c=>c.usagePage===0xff90&&matches55(c,true));
    if(c){
      const parse=r=>{
        if(r.length<4||r.length>65||r[0]!==0x55||r[1]!==0x65)return;
        if(r[3]===0x1a)return off;
        if(r[3]===4&&r[2]===100)return {...level(100,false),full:true};
        if(r[3]===2&&r[2]>=1&&r[2]<=100)return level(r[2],false);
      };
      return {driver:'xiberia_c001',name:'XIBERIA K03S',kind:'headset',via:'radio',collection:c,prefer:2,ids:[0x55,0],replyIds:[0x55,0],outputSize:63,tryUnnumbered:true,input:parse,
        read:io=>io.ask([0x55,0x65,1],parse,800)};
    }
  }

  // 7. MCHOSE A5 Ultra / G3 Ultra Dual 8K on Realtek VID (0BDA:4762): exact product name + FF01:0001 feature 0x11 (64B inverted).
  if(v===0x0bda&&p===0x4762){
    const low=(d.productName||'').trim().toLowerCase();
    if(['a5 ultra','mchose a5 ultra','g3 mouse 8k'].includes(low)&&has(cs,0xff01,1,c=>len(c,'feature',0x11)===64)){
      const req=new Uint8Array(64).fill(255);req[0]=249;
      return {driver:'mchose_a5_ultra',name:low==='g3 mouse 8k'?'MCHOSE G3 Ultra 8K':'MCHOSE A5 Ultra',kind:'mouse',quiet:true,read:async io=>{
        await io.set(0x11,req);await io.pause(120);
        const data=await io.get(0x11);
        if(data.length<12||data[0]!==249)return;
        const b=data.subarray(1,12).map(n=>n^255);
        if(!b.some(Boolean))return off;
        const vid=b[0]+256*b[1];
        if((vid===1||vid===0x0bda)&&b[9]>0&&b[9]<=100)return {...level(b[9],!!b[10]),via:!b[8]&&b[10]?'cable':'radio'};
      }};
    }
  }

  // 8. Verified known_receivers catalog (24 shared read-only protocol families, exact VID/PID + collection signature).
  const row=mapOf().get((v<<16)|p);
  if(!row)return;
  const [, , fam, fixedName, isCable]=row;
  const via=isCable?'cable':'radio';
  const kb=fam==='evision'||fam==='evision_atk'||fam==='semico';
  const hs=fam==='hecate'||fam==='xiberia';
  const kind=hs?'headset':kb?'keyboard':'mouse';
  const name=fixedName||neutral(d.productName,hs?'Wireless headset':kb?'Wireless keyboard':'Wireless mouse');
  const drv='kr_'+fam;

  switch(fam){
    case 'compx':{
      if(!has(cs,0xff02,2,c=>len(c,'input',8)===16&&len(c,'output',8)===16))return;
      const req=new Uint8Array(17);req[0]=8;req[1]=4;req[16]=0x49;
      return {driver:drv,name,kind,via,replyIds:[8],read:io=>io.ask(req,r=>
        r.length===17&&r[0]===8&&r[1]===4&&sum(r)===0x55&&r[6]<=100?(r[6]===0&&!isCable?off:level(r[6],r[7]===1)):undefined,800)};
    }
    case 'bitmouse':
    case 'bitmouse_cable':{
      if(!has(cs,0xff05,1,c=>[63,64].includes(len(c,'output',8))&&len(c,'input',8)>=8))return;
      const target=fam==='bitmouse_cable'?0:1;
      const ask=(io,cmd)=>{
        const s=(0x72+2+target+cmd+1)&255;
        return io.ask([8,s,0x72,2,0,target,cmd,1],r=>r.length>=8&&r[0]===8&&r[1]===0x72&&r[5]===cmd?(r[2]===255?off:r[7]):undefined,700);
      };
      return {driver:drv,name,kind,via,replyIds:[8],read:async io=>{
        const n=await ask(io,7);
        if(n?.off)return off;
        if(n==null||n>100)return;
        const c=await ask(io,15);
        return level(n,c===1?true:c===0?false:null);
      }};
    }
    case 'holtek':{
      if(!has(cs,0xff10,1,c=>len(c,'feature',0)>=8&&len(c,'input',0)>=10))return;
      return {driver:drv,name,kind,via,read:io=>io.askFeature([0,0x82],r=>{
        if(r.length<10||r[0]!==0x82)return;
        if(r[9]===0)return off;
        const n=r[8]&127;
        if(n<=100)return level(n,!!(r[8]&128));
      })};
    }
    case 'drivercore':
    case 'drivercore_near':{
      const c=fam==='drivercore_near'?has(cs,0xffa0,2,x=>len(x,'feature',0)===64):has(cs,0xffff,null,x=>len(x,'feature',0)===64);
      if(!c)return;
      return {driver:drv,name,kind,via,read:async io=>{
        await io.set(0,[0,0,2,2,0,0x83]);
        for(let i=0;i<3;i++){
          await io.pause(i?60:100);
          const r=await io.get(0);
          if(r.length>=8&&r[3]===2&&r[5]===0x83){
            if(r[0]===0xa0)return off;
            if((r[0]===0xa1||r[0]===0xa2)&&r[7]<=100)return !isCable&&!r[7]?off:level(r[7],r[6]===1);
          }
        }
      }};
    }
    case 'launcher':{
      if(!has(cs,0xff0a,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64))return;
      const req=new Uint8Array(65);req[1]=8;req[4]=1;req[64]=0x46;
      return {driver:drv,name,kind,via,replyIds:[0],read:io=>io.ask(req,r=>{
        if(r.length<12||r[0]!==8||r[3]!==1)return;
        if(r[11]>100)return;
        return r[11]===0&&!isCable?off:level(r[11],r[10]===1);
      },700)};
    }
    case 'icarus':{
      if(!has(cs,0xffb2,1,c=>[63,64].includes(len(c,'input',6))&&[63,64].includes(len(c,'output',6))))return;
      return {driver:drv,name,kind,via,replyIds:[6],read:io=>io.ask([6,5,0x26],r=>{
        if(r.length>=14&&r[0]===6&&r[1]===5&&r[2]===0x26&&r[13]>=1&&r[13]<=100)return level(r[13]);
        if(r.length>=8&&r[0]===6&&r[1]===0xfa&&r[6]>=1&&r[6]<=100)return level(r[6],r[7]===1);
      },800)};
    }
    case 'raigor':{
      if(!has(cs,0xffb5,1,c=>len(c,'input',0xb5)===7&&len(c,'output',0xb5)===7))return;
      const parse=r=>{
        if(r.length<8||r[0]!==0xb5||r[1]!==0x67)return;
        if(r[7]===0)return off;
        if(r[7]>=1&&r[7]<=100)return level(r[7]);
      };
      return {driver:drv,name,kind,via,ids:[0xb5],replyIds:[0xb5],input:parse,read:io=>io.ask([0xb5,0x67,0,0,0,0,0,0],parse,1000)};
    }
    case 'telink':{
      if(!has(cs,0x008c,1,c=>len(c,'feature',0x51)>=20))return;
      return {driver:drv,name,kind,via,read:async io=>{
        const req=new Uint8Array(20);req[0]=6;
        await io.set(0x51,req);
        for(let i=0;i<5;i++){
          await io.pause(40);const r=await io.get(0x51);
          if(r.length>=12&&r[0]===6&&r[1]===1&&((r[3]===0x8a&&r[4]===0x24)||(r[3]===0xe1&&r[4]===0xff))&&[0,8,9].includes(r[9]&15)&&r[11]<=1&&r[10]>=1&&r[10]<=100)
            return level(r[10],r[11]===1);
        }
      }};
    }
    case 'sinowealth':{
      if(!has(cs,0xff00,1,c=>len(c,'feature',5)===7&&!c.inputReports?.length&&!c.outputReports?.length))return;
      return {driver:drv,name,kind,via,read:async io=>{
        await io.set(5,[0x80]);await io.pause(100);
        const lk=await io.get(5);
        if(lk.length<3||lk[0]!==0x80)return;
        if(lk[1]!==1)return off;
        await io.set(5,[0x90]);await io.pause(100);
        const b=await io.get(5);
        if(b.length>=3&&b[0]===0x90&&b[1]===0x11&&b[2]<=100)return level(b[2]);
      }};
    }
    case 'nearlink':{
      if(!has(cs,0xffa0,2,c=>[63,64].includes(len(c,'input',0xa1))&&[63,64,255].includes(len(c,'output',0xa0))))return;
      return {driver:drv,name,kind,via,replyIds:[0xa1],read:io=>io.ask([0xa0,2],r=>
        [64,65].includes(r.length)&&r[0]===0xa1&&r[1]===2&&r[20]===2&&r[21]===0x25&&r[22]<=100?level(r[22]):undefined,1000)};
    }
    case 'yjx':{
      if(!has(cs,0xff01,0x10,c=>len(c,'input',0)===64&&len(c,'output',0)===64))return;
      return {driver:drv,name,kind,via,replyIds:[0],read:io=>io.ask([0,0x55,0x30,0xa5,0x0b,0x2e,1,1,1],r=>
        r.length>=10&&starts(r,[0xaa,0x30])&&r[8]>=1&&r[8]<=100&&r[9]<=1?level(r[8],r[9]===1):undefined,1000)};
    }
    case 'evision_mouse':
    case 'evision':
    case 'evision_atk':{
      if(!has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4))))return;
      const variant=fam==='evision_mouse'?2:fam==='evision_atk'?6:0;
      let seq=1;
      return {driver:drv,name,kind,via,quiet:kb,interval:kb?300000:undefined,replyIds:[4],read:io=>{
        const s=seq=(seq%0xfffe)+1;
        return io.ask([4,s&255,s>>8,0x1a,variant],r=>{
          if(r.length>=10&&r[0]===4&&r[1]===(s&255)&&r[2]===(s>>8)&&r[3]===0x1a&&!r[5]&&!r[6]&&(r[8]||r[9])&&r[8]<=100&&r[9]<=2)
            return level(r[8],r[9]!==0);
        },1200);
      }};
    }
    case 'hecate_mouse':{
      if(!has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4))))return;
      return {driver:drv,name,kind,via,replyIds:[4],read:io=>io.ask([4,0x20,0,0x1a,6],r=>{
        if(r.length>=10&&starts(r,[4,0x20,0,0x1a])&&!r[5]&&!r[6]&&(r[8]||r[9])&&r[8]<=100&&r[9]<=2)
          return level(r[8],r[9]===2||r[9]===1&&!!isCable&&r[8]<100);
      },1200)};
    }
    case 'crociris':{
      if(!has(cs,0xff0a,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64))return;
      return {driver:drv,name,kind,via,replyIds:[0],read:io=>io.ask([0,0xaa,0x12],r=>
        r.length>=7&&r[0]===0x55&&r[1]===0x12&&r[5]>=1&&r[5]<=100?{...level(r[5],r[4]===1),full:r[6]===1&&r[5]===100}:undefined,800)};
    }
    case 'scyrox':{
      if(!has(cs,0xff00,2,c=>[63,64].includes(len(c,'input',8))&&[63,64].includes(len(c,'output',8))))return;
      return {driver:drv,name,kind,via,replyIds:[8],read:io=>io.ask([8,0x0e],r=>
        r.length>=7&&r[0]===8&&r[1]===0x0e&&(r[3]===0?off:r[4]>=1&&r[4]<=100?level(r[4],r[5]===1):undefined),800)};
    }
    case 'delux_m800':{
      if(!has(cs,0xff00,1,c=>len(c,'feature',12)===32))return;
      let seq=0;
      return {driver:drv,name,kind,via,read:async io=>{
        seq=seq>=255?1:seq+1;
        await io.set(12,[1,0x20,0,seq]);
        for(let i=0;i<3;i++){
          await io.pause(20);
          const r=await io.get(12);
          if(r.length>=21&&r[1]===0x20&&!r[2]&&r[5]&&r[17]<=100&&r[18]<=2&&r[20])
            return {...level(r[17],r[18]===1),full:r[18]===2&&r[17]===100};
        }
      }};
    }
    case 'semico_mouse':
    case 'semico':{
      if(!has(cs,0xff02,2,c=>len(c,'input',0)===64&&len(c,'output',0)===64))return;
      return {driver:drv,name,kind,via,quiet:kb,interval:kb?300000:undefined,read:io=>io.ask([0,0xaa,0x55,0xcc,0x33,0x0e],r=>{
        if(r.length<7||!starts(r,[0xaa,0x55,0xcc,0x33,0x0e]))return;
        if(r[6]===0)return off;
        if(r[6]>=1&&r[6]<=3&&r[5]<=100)return level(r[5]);
      },600)};
    }
    case 'hecate':{
      const rid=isCable?0xe0:0xd0;
      if(!has(cs,0xff02,2,c=>[63,64].includes(len(c,'input',rid))&&[63,64].includes(len(c,'output',rid))))return;
      return {driver:drv,name,kind,via,replyIds:[rid],read:io=>io.ask([rid,0x35,0xbb,1,0],r=>{
        const ok=isCable?r[3]===7:[10,3,4].includes(r[3]);
        if(r.length>=8&&starts(r,[rid,0x35,0xbb])&&ok&&!r[4]&&r[5]<=1&&r[6]>=1&&r[6]<=100)return level(r[6],r[7]!==0);
      },800)};
    }
    case 'xiberia':{
      const c=cs.find(c=>c.usagePage===0xff90&&matches55(c,true));
      if(!c)return;
      const parse=r=>{
        if(r.length<4||r.length>65||r[0]!==0x55)return;
        if(r[1]===0x65&&r[2]===0&&r[3]>=1&&r[3]<=100)return level(r[3]);
        if(r[1]===0x10&&r[2]===1&&r[4]===1&&(r[7]&127)<=100)return level(r[7]&127);
        if(r[1]===0x65&&r[3]===0x1a)return off;
        if(r[1]===0x65&&r[3]===4&&r[2]<=100)return {...level(100,false),full:true};
        if(r[1]===0x65&&r[2]>=1&&r[2]<=100&&(r[3]===2||r[3]===3))return level(r[2],r[3]===3);
      };
      return {driver:drv,name,kind,via,collection:c,prefer:2,ids:[0x55,0],replyIds:[0x55,0],outputSize:63,tryUnnumbered:true,input:parse,read:async io=>{
        const a=await io.ask([0x55,0x65,0],parse,500);
        if(a)return a;
        return io.ask([0x55,0x65,1],parse,500);
      }};
    }
  }
}
