export const AIRCRAFT_TYPE_NAMES: Record<string, string> = {
  // Airbus narrowbody
  A318: 'Airbus A318',
  A319: 'Airbus A319',
  A19N: 'Airbus A319neo',
  A320: 'Airbus A320',
  A20N: 'Airbus A320neo',
  A321: 'Airbus A321',
  A21N: 'Airbus A321neo',
  BCS1: 'Airbus A220-100',
  BCS3: 'Airbus A220-300',
  // Airbus widebody
  A306: 'Airbus A300-600',
  A332: 'Airbus A330-200',
  A333: 'Airbus A330-300',
  A338: 'Airbus A330-800neo',
  A339: 'Airbus A330-900neo',
  A342: 'Airbus A340-200',
  A343: 'Airbus A340-300',
  A346: 'Airbus A340-600',
  A359: 'Airbus A350-900',
  A35K: 'Airbus A350-1000',
  A388: 'Airbus A380-800',
  // Boeing narrowbody
  B712: 'Boeing 717-200',
  B733: 'Boeing 737-300',
  B734: 'Boeing 737-400',
  B735: 'Boeing 737-500',
  B736: 'Boeing 737-600',
  B737: 'Boeing 737-700',
  B738: 'Boeing 737-800',
  B739: 'Boeing 737-900',
  B37M: 'Boeing 737 MAX 7',
  B38M: 'Boeing 737 MAX 8',
  B39M: 'Boeing 737 MAX 9',
  B3XM: 'Boeing 737 MAX 10',
  B752: 'Boeing 757-200',
  B753: 'Boeing 757-300',
  // Boeing widebody
  B744: 'Boeing 747-400',
  B748: 'Boeing 747-8',
  B762: 'Boeing 767-200',
  B763: 'Boeing 767-300',
  B764: 'Boeing 767-400',
  B772: 'Boeing 777-200',
  B77L: 'Boeing 777-200LR/F',
  B773: 'Boeing 777-300',
  B77W: 'Boeing 777-300ER',
  B788: 'Boeing 787-8 Dreamliner',
  B789: 'Boeing 787-9 Dreamliner',
  B78X: 'Boeing 787-10 Dreamliner',
  // Regional jets & turboprops
  E145: 'Embraer ERJ-145',
  E170: 'Embraer E170',
  E175: 'Embraer E175',
  E75L: 'Embraer E175 Long',
  E190: 'Embraer E190',
  E195: 'Embraer E195',
  E290: 'Embraer E190-E2',
  E295: 'Embraer E195-E2',
  CRJ2: 'Bombardier CRJ-200',
  CRJ7: 'Bombardier CRJ-700',
  CRJ9: 'Bombardier CRJ-900',
  CRJX: 'Bombardier CRJ-1000',
  AT45: 'ATR 42-500',
  AT72: 'ATR 72',
  AT76: 'ATR 72-600',
  DH8D: 'Dash 8 Q400',
  // Cargo / Classic
  MD11: 'McDonnell Douglas MD-11',
  DC10: 'McDonnell Douglas DC-10',
  // Business jets
  C25A: 'Cessna Citation CJ2',
  C25B: 'Cessna Citation CJ3',
  C525: 'Cessna CitationJet',
  C550: 'Cessna Citation II',
  C560: 'Cessna Citation V/Ultra',
  C56X: 'Cessna Citation Excel',
  C650: 'Cessna Citation III/VI/VII',
  C680: 'Cessna Citation Sovereign',
  C68A: 'Cessna Citation Latitude',
  C700: 'Cessna Citation Longitude',
  C750: 'Cessna Citation X',
  CL30: 'Challenger 300',
  CL35: 'Challenger 350',
  CL60: 'Challenger 600',
  GLEX: 'Bombardier Global Express',
  GL5T: 'Bombardier Global 5000',
  GL7T: 'Bombardier Global 7500',
  GLF4: 'Gulfstream G450',
  GLF5: 'Gulfstream G550',
  GLF6: 'Gulfstream G650',
  G280: 'Gulfstream G280',
  FA50: 'Dassault Falcon 50',
  FA7X: 'Dassault Falcon 7X',
  FA8X: 'Dassault Falcon 8X',
  F900: 'Dassault Falcon 900',
  F2TH: 'Dassault Falcon 2000',
  H25B: 'Hawker 800XP',
  BE40: 'Beechjet 400',
  LJ35: 'Learjet 35',
  LJ45: 'Learjet 45',
  LJ60: 'Learjet 60',
  LJ75: 'Learjet 75',
  E50P: 'Embraer Phenom 100',
  E55P: 'Embraer Phenom 300',
  PC24: 'Pilatus PC-24',
  // General aviation
  C152: 'Cessna 152',
  C172: 'Cessna 172 Skyhawk',
  C182: 'Cessna 182 Skylane',
  C208: 'Cessna 208 Caravan',
  P28A: 'Piper PA-28 Cherokee',
  PA34: 'Piper Seneca',
  DA40: 'Diamond DA40',
  DA42: 'Diamond DA42',
  SR20: 'Cirrus SR20',
  SR22: 'Cirrus SR22',
  PC12: 'Pilatus PC-12',
  TBM9: 'Daher TBM 900',
  BE20: 'Beechcraft King Air 200',
  BE35: 'Beechcraft Bonanza',
  // Helicopters
  R22: 'Robinson R22',
  R44: 'Robinson R44',
  EC35: 'Airbus H135',
  H145: 'Airbus H145',
  EC45: 'Airbus H145',
  AS50: 'Airbus H125',
  S76: 'Sikorsky S-76',
  AW39: 'AgustaWestland AW139',
  B06: 'Bell 206',
  B407: 'Bell 407',
};

const HEAVY_TYPES = new Set([
  'A332', 'A333', 'A338', 'A339', 'A342', 'A343', 'A346', 'A359', 'A35K', 'A388',
  'B744', 'B748', 'B762', 'B763', 'B764', 'B772', 'B77L', 'B773', 'B77W', 'B788', 'B789', 'B78X',
  'MD11', 'DC10',
]);

const HELI_TYPES = new Set([
  'R22', 'R44', 'EC35', 'H145', 'EC45', 'AS50', 'S76', 'AW39', 'B06', 'B407',
]);

const LIGHT_TYPES = new Set([
  'C152', 'C172', 'C182', 'C208', 'P28A', 'PA34', 'DA40', 'DA42', 'SR20', 'SR22',
  'PC12', 'TBM9', 'BE20', 'BE35', 'AT45', 'AT72', 'AT76', 'DH8D',
]);

export type AircraftSizeClass = 'heavy' | 'medium' | 'light' | 'heli';

export function getAircraftSizeClass(type?: string, category?: string): AircraftSizeClass {
  const t = type?.toUpperCase();
  if (t && HELI_TYPES.has(t)) return 'heli';
  if (category === 'A7') return 'heli';
  if (t && HEAVY_TYPES.has(t)) return 'heavy';
  if (category === 'A5' || category === 'A4') return 'heavy';
  if (t && LIGHT_TYPES.has(t)) return 'light';
  if (category === 'A1') return 'light';
  return 'medium';
}
