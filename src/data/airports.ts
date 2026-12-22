import type { Airport } from '../types/flight';
import { haversineNm } from '../utils/geo';

export const AIRPORTS: Airport[] = [
  // Turkey (comprehensive coverage)
  { iata: 'IST', icao: 'LTFM', name: 'Istanbul Airport', city: 'Istanbul', country: 'Turkey', lat: 41.2753, lon: 28.7519 },
  { iata: 'SAW', icao: 'LTFJ', name: 'Sabiha Gökçen International', city: 'Istanbul', country: 'Turkey', lat: 40.8986, lon: 29.3092 },
  { iata: 'ISL', icao: 'LTBA', name: 'Istanbul Atatürk Airport', city: 'Istanbul', country: 'Turkey', lat: 40.9769, lon: 28.8146 },
  { iata: 'ESB', icao: 'LTAC', name: 'Esenboğa International', city: 'Ankara', country: 'Turkey', lat: 40.1281, lon: 32.9951 },
  { iata: 'ADB', icao: 'LTBJ', name: 'Adnan Menderes Airport', city: 'Izmir', country: 'Turkey', lat: 38.2924, lon: 27.1570 },
  { iata: 'AYT', icao: 'LTAI', name: 'Antalya Airport', city: 'Antalya', country: 'Turkey', lat: 36.8987, lon: 30.8005 },
  { iata: 'DLM', icao: 'LTBS', name: 'Dalaman Airport', city: 'Dalaman', country: 'Turkey', lat: 36.7131, lon: 28.7925 },
  { iata: 'BJV', icao: 'LTFE', name: 'Milas-Bodrum Airport', city: 'Bodrum', country: 'Turkey', lat: 37.2506, lon: 27.6643 },
  { iata: 'TZX', icao: 'LTCG', name: 'Trabzon Airport', city: 'Trabzon', country: 'Turkey', lat: 40.9951, lon: 39.7897 },
  { iata: 'COV', icao: 'LTDB', name: 'Çukurova International', city: 'Adana / Mersin', country: 'Turkey', lat: 36.8992, lon: 35.0672 },
  { iata: 'ADA', icao: 'LTAF', name: 'Adana Şakirpaşa', city: 'Adana', country: 'Turkey', lat: 36.9822, lon: 35.2804 },
  { iata: 'GZT', icao: 'LTAJ', name: 'Gaziantep Oğuzeli', city: 'Gaziantep', country: 'Turkey', lat: 36.9472, lon: 37.4787 },
  { iata: 'ASR', icao: 'LTAU', name: 'Kayseri Erkilet', city: 'Kayseri', country: 'Turkey', lat: 38.7704, lon: 35.4954 },
  { iata: 'NAV', icao: 'LTAZ', name: 'Nevşehir Kapadokya', city: 'Cappadocia', country: 'Turkey', lat: 38.7719, lon: 34.5345 },
  { iata: 'KYA', icao: 'LTAN', name: 'Konya Airport', city: 'Konya', country: 'Turkey', lat: 37.9790, lon: 32.5619 },
  { iata: 'DIY', icao: 'LTCC', name: 'Diyarbakır Airport', city: 'Diyarbakır', country: 'Turkey', lat: 37.8939, lon: 40.2010 },
  { iata: 'VAN', icao: 'LTCI', name: 'Van Ferit Melen', city: 'Van', country: 'Turkey', lat: 38.4682, lon: 43.3323 },
  { iata: 'ERZ', icao: 'LTCE', name: 'Erzurum Airport', city: 'Erzurum', country: 'Turkey', lat: 39.9565, lon: 41.1702 },
  { iata: 'SZF', icao: 'LTFH', name: 'Samsun-Çarşamba', city: 'Samsun', country: 'Turkey', lat: 41.2545, lon: 36.5671 },
  { iata: 'GZP', icao: 'LTFG', name: 'Gazipaşa-Alanya', city: 'Alanya', country: 'Turkey', lat: 36.2992, lon: 32.3006 },
  { iata: 'ECN', icao: 'LCEN', name: 'Ercan International', city: 'Nicosia', country: 'Cyprus', lat: 35.1547, lon: 33.4961 },

  // Europe
  { iata: 'LHR', icao: 'EGLL', name: 'London Heathrow', city: 'London', country: 'United Kingdom', lat: 51.4700, lon: -0.4543 },
  { iata: 'LGW', icao: 'EGKK', name: 'London Gatwick', city: 'London', country: 'United Kingdom', lat: 51.1537, lon: -0.1821 },
  { iata: 'STN', icao: 'EGSS', name: 'London Stansted', city: 'London', country: 'United Kingdom', lat: 51.8850, lon: 0.2350 },
  { iata: 'LTN', icao: 'EGGW', name: 'London Luton', city: 'London', country: 'United Kingdom', lat: 51.8747, lon: -0.3683 },
  { iata: 'LCY', icao: 'EGLC', name: 'London City', city: 'London', country: 'United Kingdom', lat: 51.5053, lon: 0.0553 },
  { iata: 'MAN', icao: 'EGCC', name: 'Manchester Airport', city: 'Manchester', country: 'United Kingdom', lat: 53.3537, lon: -2.2750 },
  { iata: 'EDI', icao: 'EGPH', name: 'Edinburgh Airport', city: 'Edinburgh', country: 'United Kingdom', lat: 55.9500, lon: -3.3725 },
  { iata: 'BHX', icao: 'EGBB', name: 'Birmingham Airport', city: 'Birmingham', country: 'United Kingdom', lat: 52.4539, lon: -1.7480 },
  { iata: 'DUB', icao: 'EIDW', name: 'Dublin Airport', city: 'Dublin', country: 'Ireland', lat: 53.4213, lon: -6.2701 },
  { iata: 'CDG', icao: 'LFPG', name: 'Paris Charles de Gaulle', city: 'Paris', country: 'France', lat: 49.0097, lon: 2.5479 },
  { iata: 'ORY', icao: 'LFPO', name: 'Paris Orly', city: 'Paris', country: 'France', lat: 48.7262, lon: 2.3652 },
  { iata: 'NCE', icao: 'LFMN', name: 'Nice Côte d\'Azur', city: 'Nice', country: 'France', lat: 43.6584, lon: 7.2159 },
  { iata: 'LYS', icao: 'LFLL', name: 'Lyon-Saint Exupéry', city: 'Lyon', country: 'France', lat: 45.7256, lon: 5.0811 },
  { iata: 'MRS', icao: 'LFML', name: 'Marseille Provence', city: 'Marseille', country: 'France', lat: 43.4393, lon: 5.2214 },
  { iata: 'TLS', icao: 'LFBO', name: 'Toulouse-Blagnac', city: 'Toulouse', country: 'France', lat: 43.6291, lon: 1.3638 },
  { iata: 'AMS', icao: 'EHAM', name: 'Amsterdam Schiphol', city: 'Amsterdam', country: 'Netherlands', lat: 52.3105, lon: 4.7683 },
  { iata: 'EIN', icao: 'EHEH', name: 'Eindhoven Airport', city: 'Eindhoven', country: 'Netherlands', lat: 51.4501, lon: 5.3745 },
  { iata: 'BRU', icao: 'EBBR', name: 'Brussels Airport', city: 'Brussels', country: 'Belgium', lat: 50.9010, lon: 4.4844 },
  { iata: 'FRA', icao: 'EDDF', name: 'Frankfurt Airport', city: 'Frankfurt', country: 'Germany', lat: 50.0379, lon: 8.5622 },
  { iata: 'MUC', icao: 'EDDM', name: 'Munich Airport', city: 'Munich', country: 'Germany', lat: 48.3538, lon: 11.7861 },
  { iata: 'BER', icao: 'EDDB', name: 'Berlin Brandenburg', city: 'Berlin', country: 'Germany', lat: 52.3667, lon: 13.5033 },
  { iata: 'DUS', icao: 'EDDL', name: 'Düsseldorf Airport', city: 'Düsseldorf', country: 'Germany', lat: 51.2895, lon: 6.7668 },
  { iata: 'HAM', icao: 'EDDH', name: 'Hamburg Airport', city: 'Hamburg', country: 'Germany', lat: 53.6304, lon: 9.9882 },
  { iata: 'CGN', icao: 'EDDK', name: 'Cologne Bonn Airport', city: 'Cologne', country: 'Germany', lat: 50.8659, lon: 7.1427 },
  { iata: 'STR', icao: 'EDDS', name: 'Stuttgart Airport', city: 'Stuttgart', country: 'Germany', lat: 48.6899, lon: 9.2220 },
  { iata: 'HAJ', icao: 'EDDV', name: 'Hannover Airport', city: 'Hannover', country: 'Germany', lat: 52.4611, lon: 9.6851 },
  { iata: 'ZRH', icao: 'LSZH', name: 'Zurich Airport', city: 'Zurich', country: 'Switzerland', lat: 47.4647, lon: 8.5492 },
  { iata: 'GVA', icao: 'LSGG', name: 'Geneva Airport', city: 'Geneva', country: 'Switzerland', lat: 46.2381, lon: 6.1089 },
  { iata: 'BSL', icao: 'LFSB', name: 'EuroAirport Basel-Mulhouse', city: 'Basel', country: 'Switzerland', lat: 47.5900, lon: 7.5299 },
  { iata: 'VIE', icao: 'LOWW', name: 'Vienna International', city: 'Vienna', country: 'Austria', lat: 48.1103, lon: 16.5697 },
  { iata: 'MAD', icao: 'LEMD', name: 'Adolfo Suárez Madrid-Barajas', city: 'Madrid', country: 'Spain', lat: 40.4983, lon: -3.5676 },
  { iata: 'BCN', icao: 'LEBL', name: 'Barcelona-El Prat', city: 'Barcelona', country: 'Spain', lat: 41.2974, lon: 2.0833 },
  { iata: 'PMI', icao: 'LEPA', name: 'Palma de Mallorca', city: 'Palma de Mallorca', country: 'Spain', lat: 39.5517, lon: 2.7388 },
  { iata: 'AGP', icao: 'LEMG', name: 'Málaga-Costa del Sol', city: 'Málaga', country: 'Spain', lat: 36.6749, lon: -4.4991 },
  { iata: 'ALC', icao: 'LEAL', name: 'Alicante-Elche', city: 'Alicante', country: 'Spain', lat: 38.2822, lon: -0.5582 },
  { iata: 'LIS', icao: 'LPPT', name: 'Lisbon Humberto Delgado', city: 'Lisbon', country: 'Portugal', lat: 38.7742, lon: -9.1342 },
  { iata: 'OPO', icao: 'LPPR', name: 'Porto Airport', city: 'Porto', country: 'Portugal', lat: 41.2481, lon: -8.6814 },
  { iata: 'FCO', icao: 'LIRF', name: 'Rome Fiumicino', city: 'Rome', country: 'Italy', lat: 41.8003, lon: 12.2389 },
  { iata: 'MXP', icao: 'LIMC', name: 'Milan Malpensa', city: 'Milan', country: 'Italy', lat: 45.6306, lon: 8.7281 },
  { iata: 'LIN', icao: 'LIML', name: 'Milan Linate', city: 'Milan', country: 'Italy', lat: 45.4451, lon: 9.2767 },
  { iata: 'BGY', icao: 'LIME', name: 'Milan Bergamo', city: 'Milan', country: 'Italy', lat: 45.6739, lon: 9.7042 },
  { iata: 'VCE', icao: 'LIPZ', name: 'Venice Marco Polo', city: 'Venice', country: 'Italy', lat: 45.5053, lon: 12.3519 },
  { iata: 'NAP', icao: 'LIRN', name: 'Naples International', city: 'Naples', country: 'Italy', lat: 40.8860, lon: 14.2908 },
  { iata: 'BLQ', icao: 'LIPE', name: 'Bologna Guglielmo Marconi', city: 'Bologna', country: 'Italy', lat: 44.5354, lon: 11.2887 },
  { iata: 'ATH', icao: 'LGAV', name: 'Athens International', city: 'Athens', country: 'Greece', lat: 37.9364, lon: 23.9445 },
  { iata: 'SKG', icao: 'LGTS', name: 'Thessaloniki Airport', city: 'Thessaloniki', country: 'Greece', lat: 40.5197, lon: 22.9709 },
  { iata: 'HER', icao: 'LGIR', name: 'Heraklion International', city: 'Heraklion', country: 'Greece', lat: 35.3397, lon: 25.1803 },
  { iata: 'CPH', icao: 'EKCH', name: 'Copenhagen Airport', city: 'Copenhagen', country: 'Denmark', lat: 55.6180, lon: 12.6508 },
  { iata: 'OSL', icao: 'ENGM', name: 'Oslo Gardermoen', city: 'Oslo', country: 'Norway', lat: 60.1939, lon: 11.1004 },
  { iata: 'ARN', icao: 'ESSA', name: 'Stockholm Arlanda', city: 'Stockholm', country: 'Sweden', lat: 59.6519, lon: 17.9186 },
  { iata: 'HEL', icao: 'EFHK', name: 'Helsinki-Vantaa', city: 'Helsinki', country: 'Finland', lat: 60.3172, lon: 24.9633 },
  { iata: 'KEF', icao: 'BIKF', name: 'Keflavík International', city: 'Reykjavik', country: 'Iceland', lat: 63.9850, lon: -22.6056 },
  { iata: 'WAW', icao: 'EPWA', name: 'Warsaw Chopin', city: 'Warsaw', country: 'Poland', lat: 52.1657, lon: 20.9671 },
  { iata: 'KRK', icao: 'EPKK', name: 'Kraków John Paul II', city: 'Kraków', country: 'Poland', lat: 50.0777, lon: 19.7848 },
  { iata: 'PRG', icao: 'LKPR', name: 'Václav Havel Prague', city: 'Prague', country: 'Czechia', lat: 50.1008, lon: 14.2600 },
  { iata: 'BUD', icao: 'LHBP', name: 'Budapest Ferenc Liszt', city: 'Budapest', country: 'Hungary', lat: 47.4298, lon: 19.2611 },
  { iata: 'OTP', icao: 'LROP', name: 'Bucharest Henri Coandă', city: 'Bucharest', country: 'Romania', lat: 44.5711, lon: 26.0850 },
  { iata: 'SOF', icao: 'LBSF', name: 'Sofia Airport', city: 'Sofia', country: 'Bulgaria', lat: 42.6967, lon: 23.4114 },
  { iata: 'BEG', icao: 'LYBE', name: 'Belgrade Nikola Tesla', city: 'Belgrade', country: 'Serbia', lat: 44.8184, lon: 20.3091 },
  { iata: 'ZAG', icao: 'LDZA', name: 'Zagreb Franjo Tuđman', city: 'Zagreb', country: 'Croatia', lat: 45.7429, lon: 16.0688 },
  { iata: 'RIX', icao: 'EVRA', name: 'Riga International', city: 'Riga', country: 'Latvia', lat: 56.9236, lon: 23.9711 },
  { iata: 'LCA', icao: 'LCLK', name: 'Larnaca International', city: 'Larnaca', country: 'Cyprus', lat: 34.8751, lon: 33.6249 },
  { iata: 'MLA', icao: 'LMML', name: 'Malta International', city: 'Valletta', country: 'Malta', lat: 35.8575, lon: 14.4775 },
  { iata: 'SVO', icao: 'UUEE', name: 'Sheremetyevo International', city: 'Moscow', country: 'Russia', lat: 55.9726, lon: 37.4146 },
  { iata: 'DME', icao: 'UUDD', name: 'Domodedovo International', city: 'Moscow', country: 'Russia', lat: 55.4088, lon: 37.9063 },
  { iata: 'LED', icao: 'ULLI', name: 'Pulkovo Airport', city: 'Saint Petersburg', country: 'Russia', lat: 59.8003, lon: 30.2625 },

  // Middle East & North Africa
  { iata: 'DXB', icao: 'OMDB', name: 'Dubai International', city: 'Dubai', country: 'UAE', lat: 25.2532, lon: 55.3657 },
  { iata: 'DWC', icao: 'OMDW', name: 'Al Maktoum International', city: 'Dubai', country: 'UAE', lat: 24.8964, lon: 55.1614 },
  { iata: 'AUH', icao: 'OMAA', name: 'Zayed International', city: 'Abu Dhabi', country: 'UAE', lat: 24.4330, lon: 54.6511 },
  { iata: 'SHJ', icao: 'OMSJ', name: 'Sharjah International', city: 'Sharjah', country: 'UAE', lat: 25.3286, lon: 55.5172 },
  { iata: 'DOH', icao: 'OTHH', name: 'Hamad International', city: 'Doha', country: 'Qatar', lat: 25.2731, lon: 51.6081 },
  { iata: 'RUH', icao: 'OERK', name: 'King Khalid International', city: 'Riyadh', country: 'Saudi Arabia', lat: 24.9576, lon: 46.6988 },
  { iata: 'JED', icao: 'OEJN', name: 'King Abdulaziz International', city: 'Jeddah', country: 'Saudi Arabia', lat: 21.6796, lon: 39.1565 },
  { iata: 'KWI', icao: 'OKKK', name: 'Kuwait International', city: 'Kuwait City', country: 'Kuwait', lat: 29.2266, lon: 47.9689 },
  { iata: 'BAH', icao: 'OBBI', name: 'Bahrain International', city: 'Manama', country: 'Bahrain', lat: 26.2708, lon: 50.6336 },
  { iata: 'MCT', icao: 'OOMS', name: 'Muscat International', city: 'Muscat', country: 'Oman', lat: 23.5933, lon: 58.2844 },
  { iata: 'AMM', icao: 'OJAI', name: 'Queen Alia International', city: 'Amman', country: 'Jordan', lat: 31.7226, lon: 35.9932 },
  { iata: 'BEY', icao: 'OLBA', name: 'Beirut-Rafic Hariri', city: 'Beirut', country: 'Lebanon', lat: 33.8209, lon: 35.4884 },
  { iata: 'TLV', icao: 'LLBG', name: 'Ben Gurion Airport', city: 'Tel Aviv', country: 'Israel', lat: 32.0114, lon: 34.8867 },
  { iata: 'GYD', icao: 'UBBB', name: 'Heydar Aliyev International', city: 'Baku', country: 'Azerbaijan', lat: 40.4675, lon: 50.0467 },
  { iata: 'TBS', icao: 'UGTB', name: 'Tbilisi International', city: 'Tbilisi', country: 'Georgia', lat: 41.6692, lon: 44.9547 },
  { iata: 'CAI', icao: 'HECA', name: 'Cairo International', city: 'Cairo', country: 'Egypt', lat: 30.1219, lon: 31.4056 },
  { iata: 'CMN', icao: 'GMMN', name: 'Mohammed V International', city: 'Casablanca', country: 'Morocco', lat: 33.3675, lon: -7.5899 },
  { iata: 'ALG', icao: 'DAAG', name: 'Houari Boumediene', city: 'Algiers', country: 'Algeria', lat: 36.6910, lon: 3.2154 },
  { iata: 'ORN', icao: 'DAOO', name: 'Oran Es Sénia', city: 'Oran', country: 'Algeria', lat: 35.6239, lon: -0.6212 },
  { iata: 'TUN', icao: 'DTTA', name: 'Tunis-Carthage', city: 'Tunis', country: 'Tunisia', lat: 36.8510, lon: 10.2272 },

  // Sub-Saharan Africa
  { iata: 'ADD', icao: 'HAAB', name: 'Addis Ababa Bole', city: 'Addis Ababa', country: 'Ethiopia', lat: 8.9779, lon: 38.7993 },
  { iata: 'NBO', icao: 'HKJK', name: 'Jomo Kenyatta International', city: 'Nairobi', country: 'Kenya', lat: -1.3192, lon: 36.9278 },
  { iata: 'JNB', icao: 'FAOR', name: 'O. R. Tambo International', city: 'Johannesburg', country: 'South Africa', lat: -26.1392, lon: 28.2460 },
  { iata: 'CPT', icao: 'FACT', name: 'Cape Town International', city: 'Cape Town', country: 'South Africa', lat: -33.9715, lon: 18.6021 },
  { iata: 'LOS', icao: 'DNMM', name: 'Murtala Muhammed', city: 'Lagos', country: 'Nigeria', lat: 6.5774, lon: 3.3212 },

  // North America
  { iata: 'JFK', icao: 'KJFK', name: 'John F. Kennedy International', city: 'New York', country: 'United States', lat: 40.6413, lon: -73.7781 },
  { iata: 'EWR', icao: 'KEWR', name: 'Newark Liberty International', city: 'New York / Newark', country: 'United States', lat: 40.6895, lon: -74.1745 },
  { iata: 'LGA', icao: 'KLGA', name: 'LaGuardia Airport', city: 'New York', country: 'United States', lat: 40.7769, lon: -73.8740 },
  { iata: 'BOS', icao: 'KBOS', name: 'Boston Logan International', city: 'Boston', country: 'United States', lat: 42.3656, lon: -71.0096 },
  { iata: 'IAD', icao: 'KIAD', name: 'Washington Dulles', city: 'Washington, D.C.', country: 'United States', lat: 38.9531, lon: -77.4565 },
  { iata: 'DCA', icao: 'KDCA', name: 'Reagan National', city: 'Washington, D.C.', country: 'United States', lat: 38.8512, lon: -77.0402 },
  { iata: 'PHL', icao: 'KPHL', name: 'Philadelphia International', city: 'Philadelphia', country: 'United States', lat: 39.8744, lon: -75.2424 },
  { iata: 'ATL', icao: 'KATL', name: 'Hartsfield-Jackson Atlanta', city: 'Atlanta', country: 'United States', lat: 33.6407, lon: -84.4277 },
  { iata: 'MIA', icao: 'KMIA', name: 'Miami International', city: 'Miami', country: 'United States', lat: 25.7959, lon: -80.2870 },
  { iata: 'MCO', icao: 'KMCO', name: 'Orlando International', city: 'Orlando', country: 'United States', lat: 28.4312, lon: -81.3081 },
  { iata: 'CLT', icao: 'KCLT', name: 'Charlotte Douglas', city: 'Charlotte', country: 'United States', lat: 35.2144, lon: -80.9473 },
  { iata: 'ORD', icao: 'KORD', name: 'Chicago O\'Hare International', city: 'Chicago', country: 'United States', lat: 41.9742, lon: -87.9073 },
  { iata: 'MDW', icao: 'KMDW', name: 'Chicago Midway', city: 'Chicago', country: 'United States', lat: 41.7868, lon: -87.7522 },
  { iata: 'DTW', icao: 'KDTW', name: 'Detroit Metropolitan', city: 'Detroit', country: 'United States', lat: 42.2162, lon: -83.3554 },
  { iata: 'MSP', icao: 'KMSP', name: 'Minneapolis-Saint Paul', city: 'Minneapolis', country: 'United States', lat: 44.8848, lon: -93.2223 },
  { iata: 'DFW', icao: 'KDFW', name: 'Dallas/Fort Worth International', city: 'Dallas', country: 'United States', lat: 32.8998, lon: -97.0403 },
  { iata: 'IAH', icao: 'KIAH', name: 'George Bush Intercontinental', city: 'Houston', country: 'United States', lat: 29.9902, lon: -95.3368 },
  { iata: 'DEN', icao: 'KDEN', name: 'Denver International', city: 'Denver', country: 'United States', lat: 39.8561, lon: -104.6737 },
  { iata: 'PHX', icao: 'KPHX', name: 'Phoenix Sky Harbor', city: 'Phoenix', country: 'United States', lat: 33.4373, lon: -112.0078 },
  { iata: 'LAS', icao: 'KLAS', name: 'Harry Reid International', city: 'Las Vegas', country: 'United States', lat: 36.0840, lon: -115.1537 },
  { iata: 'LAX', icao: 'KLAX', name: 'Los Angeles International', city: 'Los Angeles', country: 'United States', lat: 33.9416, lon: -118.4085 },
  { iata: 'SFO', icao: 'KSFO', name: 'San Francisco International', city: 'San Francisco', country: 'United States', lat: 37.6213, lon: -122.3790 },
  { iata: 'SJC', icao: 'KSJC', name: 'San José Mineta', city: 'San Jose', country: 'United States', lat: 37.3639, lon: -121.9289 },
  { iata: 'SAN', icao: 'KSAN', name: 'San Diego International', city: 'San Diego', country: 'United States', lat: 32.7338, lon: -117.1933 },
  { iata: 'SEA', icao: 'KSEA', name: 'Seattle-Tacoma International', city: 'Seattle', country: 'United States', lat: 47.4502, lon: -122.3088 },
  { iata: 'SLC', icao: 'KSLC', name: 'Salt Lake City International', city: 'Salt Lake City', country: 'United States', lat: 40.7899, lon: -111.9791 },
  { iata: 'YYZ', icao: 'CYYZ', name: 'Toronto Pearson International', city: 'Toronto', country: 'Canada', lat: 43.6777, lon: -79.6248 },
  { iata: 'YUL', icao: 'CYUL', name: 'Montréal-Trudeau', city: 'Montreal', country: 'Canada', lat: 45.4706, lon: -73.7408 },
  { iata: 'YVR', icao: 'CYVR', name: 'Vancouver International', city: 'Vancouver', country: 'Canada', lat: 49.1967, lon: -123.1815 },
  { iata: 'YYC', icao: 'CYYC', name: 'Calgary International', city: 'Calgary', country: 'Canada', lat: 51.1215, lon: -114.0076 },
  { iata: 'MEX', icao: 'MMMX', name: 'Mexico City International', city: 'Mexico City', country: 'Mexico', lat: 19.4363, lon: -99.0721 },
  { iata: 'CUN', icao: 'MMUN', name: 'Cancún International', city: 'Cancún', country: 'Mexico', lat: 21.0365, lon: -86.8771 },

  // South America
  { iata: 'GRU', icao: 'SBGR', name: 'São Paulo/Guarulhos', city: 'São Paulo', country: 'Brazil', lat: -23.4356, lon: -46.4731 },
  { iata: 'GIG', icao: 'SBGL', name: 'Rio de Janeiro/Galeão', city: 'Rio de Janeiro', country: 'Brazil', lat: -22.8099, lon: -43.2505 },
  { iata: 'EZE', icao: 'SAEZ', name: 'Ministro Pistarini (Ezeiza)', city: 'Buenos Aires', country: 'Argentina', lat: -34.8222, lon: -58.5358 },
  { iata: 'SCL', icao: 'SCEL', name: 'Arturo Merino Benítez', city: 'Santiago', country: 'Chile', lat: -33.3930, lon: -70.7858 },
  { iata: 'BOG', icao: 'SKBO', name: 'El Dorado International', city: 'Bogotá', country: 'Colombia', lat: 4.7016, lon: -74.1469 },
  { iata: 'LIM', icao: 'SPJC', name: 'Jorge Chávez International', city: 'Lima', country: 'Peru', lat: -12.0219, lon: -77.1143 },

  // Asia-Pacific
  { iata: 'DEL', icao: 'VIDP', name: 'Indira Gandhi International', city: 'Delhi', country: 'India', lat: 28.5562, lon: 77.1000 },
  { iata: 'BOM', icao: 'VABB', name: 'Chhatrapati Shivaji Maharaj', city: 'Mumbai', country: 'India', lat: 19.0896, lon: 72.8656 },
  { iata: 'BLR', icao: 'VOBL', name: 'Kempegowda International', city: 'Bengaluru', country: 'India', lat: 13.1986, lon: 77.7066 },
  { iata: 'SIN', icao: 'WSSS', name: 'Singapore Changi', city: 'Singapore', country: 'Singapore', lat: 1.3644, lon: 103.9915 },
  { iata: 'BKK', icao: 'VTBS', name: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', lat: 13.6900, lon: 100.7501 },
  { iata: 'KUL', icao: 'WMKK', name: 'Kuala Lumpur International', city: 'Kuala Lumpur', country: 'Malaysia', lat: 2.7456, lon: 101.7099 },
  { iata: 'CGK', icao: 'WIII', name: 'Soekarno-Hatta International', city: 'Jakarta', country: 'Indonesia', lat: -6.1256, lon: 106.6559 },
  { iata: 'DPS', icao: 'WADD', name: 'Ngurah Rai International', city: 'Bali', country: 'Indonesia', lat: -8.7482, lon: 115.1672 },
  { iata: 'MNL', icao: 'RPLL', name: 'Ninoy Aquino International', city: 'Manila', country: 'Philippines', lat: 14.5086, lon: 121.0194 },
  { iata: 'SGN', icao: 'VVTS', name: 'Tan Son Nhat International', city: 'Ho Chi Minh City', country: 'Vietnam', lat: 10.8188, lon: 106.6519 },
  { iata: 'HKG', icao: 'VHHH', name: 'Hong Kong International', city: 'Hong Kong', country: 'Hong Kong', lat: 22.3080, lon: 113.9185 },
  { iata: 'TPE', icao: 'RCTP', name: 'Taiwan Taoyuan', city: 'Taipei', country: 'Taiwan', lat: 25.0777, lon: 121.2328 },
  { iata: 'PVG', icao: 'ZSPD', name: 'Shanghai Pudong', city: 'Shanghai', country: 'China', lat: 31.1443, lon: 121.8083 },
  { iata: 'PEK', icao: 'ZBAA', name: 'Beijing Capital', city: 'Beijing', country: 'China', lat: 40.0799, lon: 116.6031 },
  { iata: 'PKX', icao: 'ZBAD', name: 'Beijing Daxing', city: 'Beijing', country: 'China', lat: 39.5098, lon: 116.4105 },
  { iata: 'CAN', icao: 'ZGGG', name: 'Guangzhou Baiyun', city: 'Guangzhou', country: 'China', lat: 23.3924, lon: 113.2988 },
  { iata: 'ICN', icao: 'RKSI', name: 'Incheon International', city: 'Seoul', country: 'South Korea', lat: 37.4602, lon: 126.4407 },
  { iata: 'GMP', icao: 'RKSS', name: 'Gimpo International', city: 'Seoul', country: 'South Korea', lat: 37.5583, lon: 126.7906 },
  { iata: 'HND', icao: 'RJTT', name: 'Tokyo Haneda', city: 'Tokyo', country: 'Japan', lat: 35.5494, lon: 139.7798 },
  { iata: 'NRT', icao: 'RJAA', name: 'Tokyo Narita', city: 'Tokyo', country: 'Japan', lat: 35.7720, lon: 140.3929 },
  { iata: 'KIX', icao: 'RJBB', name: 'Kansai International', city: 'Osaka', country: 'Japan', lat: 34.4347, lon: 135.2440 },
  { iata: 'SYD', icao: 'YSSY', name: 'Sydney Kingsford Smith', city: 'Sydney', country: 'Australia', lat: -33.9399, lon: 151.1753 },
  { iata: 'MEL', icao: 'YMML', name: 'Melbourne Tullamarine', city: 'Melbourne', country: 'Australia', lat: -37.6690, lon: 144.8410 },
  { iata: 'BNE', icao: 'YBBN', name: 'Brisbane Airport', city: 'Brisbane', country: 'Australia', lat: -27.3842, lon: 153.1175 },
  { iata: 'AKL', icao: 'NZAA', name: 'Auckland Airport', city: 'Auckland', country: 'New Zealand', lat: -37.0082, lon: 174.7850 },
  { iata: 'ALA', icao: 'UAAA', name: 'Almaty International', city: 'Almaty', country: 'Kazakhstan', lat: 43.3521, lon: 77.0405 },
  { iata: 'TAS', icao: 'UTTT', name: 'Tashkent International', city: 'Tashkent', country: 'Uzbekistan', lat: 41.2579, lon: 69.2812 },
];

export const AIRPORT_BY_IATA = new Map<string, Airport>(
  AIRPORTS.map((a) => [a.iata.toUpperCase(), a])
);

export const AIRPORT_BY_ICAO = new Map<string, Airport>(
  AIRPORTS.map((a) => [a.icao.toUpperCase(), a])
);

function normalize(str: string): string {
  return str
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function searchAirports(query: string, limit = 8): Airport[] {
  const q = normalize(query);
  if (!q) return [];

  const scored: Array<{ airport: Airport; score: number }> = [];

  for (const airport of AIRPORTS) {
    const iata = airport.iata.toLowerCase();
    const icao = airport.icao.toLowerCase();
    const city = normalize(airport.city);
    const name = normalize(airport.name);
    const country = normalize(airport.country);

    let score = 0;
    if (iata === q || icao === q) score = 100;
    else if (iata.startsWith(q) || icao.startsWith(q)) score = 80;
    else if (city === q) score = 75;
    else if (city.startsWith(q)) score = 60;
    else if (name.startsWith(q)) score = 50;
    else if (city.includes(q)) score = 40;
    else if (name.includes(q)) score = 30;
    else if (country.startsWith(q)) score = 20;

    if (score > 0) {
      scored.push({ airport, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.airport.iata.localeCompare(b.airport.iata))
    .slice(0, limit)
    .map((s) => s.airport);
}

export function findNearestAirports(
  lat: number,
  lon: number,
  limit = 5
): Array<Airport & { distanceNm: number }> {
  return AIRPORTS.map((airport) => ({
    ...airport,
    distanceNm: haversineNm(lat, lon, airport.lat, airport.lon),
  }))
    .sort((a, b) => a.distanceNm - b.distanceNm)
    .slice(0, limit);
}

export const DEFAULT_AIRPORT: Airport = AIRPORT_BY_IATA.get('IST')!;
