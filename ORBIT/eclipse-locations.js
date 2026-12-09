export const indianCities = [
  ['agartala', 'Agartala', 'अगरतला', 23.8315, 91.2868],
  ['ahmedabad', 'Ahmedabad', 'अहमदाबाद', 23.0225, 72.5714],
  ['aizawl', 'Aizawl', 'आइज़ोल', 23.7271, 92.7176],
  ['amritsar', 'Amritsar', 'अमृतसर', 31.6340, 74.8723],
  ['bengaluru', 'Bengaluru', 'बेंगलुरु', 12.9716, 77.5946],
  ['bhopal', 'Bhopal', 'भोपाल', 23.2599, 77.4126],
  ['bhubaneswar', 'Bhubaneswar', 'भुवनेश्वर', 20.2961, 85.8245],
  ['chandigarh', 'Chandigarh', 'चंडीगढ़', 30.7333, 76.7794],
  ['chennai', 'Chennai', 'चेन्नई', 13.0827, 80.2707],
  ['dehradun', 'Dehradun', 'देहरादून', 30.3165, 78.0322],
  ['delhi', 'Delhi', 'दिल्ली', 28.6139, 77.2090],
  ['dispur', 'Guwahati / Dispur', 'गुवाहाटी / दिसपुर', 26.1433, 91.7898],
  ['gangtok', 'Gangtok', 'गंगटोक', 27.3314, 88.6138],
  ['hyderabad', 'Hyderabad', 'हैदराबाद', 17.3850, 78.4867],
  ['imphal', 'Imphal', 'इंफाल', 24.8170, 93.9368],
  ['indore', 'Indore', 'इंदौर', 22.7196, 75.8577],
  ['itanagar', 'Itanagar', 'ईटानगर', 27.0844, 93.6053],
  ['jaipur', 'Jaipur', 'जयपुर', 26.9124, 75.7873],
  ['jammu', 'Jammu', 'जम्मू', 32.7266, 74.8570],
  ['kochi', 'Kochi', 'कोच्चि', 9.9312, 76.2673],
  ['kohima', 'Kohima', 'कोहिमा', 25.6751, 94.1086],
  ['kolkata', 'Kolkata', 'कोलकाता', 22.5726, 88.3639],
  ['leh', 'Leh', 'लेह', 34.1526, 77.5771],
  ['lucknow', 'Lucknow', 'लखनऊ', 26.8467, 80.9462],
  ['mumbai', 'Mumbai', 'मुंबई', 19.0760, 72.8777],
  ['nagpur', 'Nagpur', 'नागपुर', 21.1458, 79.0882],
  ['panaji', 'Panaji', 'पणजी', 15.4909, 73.8278],
  ['patna', 'Patna', 'पटना', 25.5941, 85.1376],
  ['puducherry', 'Puducherry', 'पुदुचेरी', 11.9416, 79.8083],
  ['pune', 'Pune', 'पुणे', 18.5204, 73.8567],
  ['raipur', 'Raipur', 'रायपुर', 21.2514, 81.6296],
  ['ranchi', 'Ranchi', 'रांची', 23.3441, 85.3096],
  ['shillong', 'Shillong', 'शिलांग', 25.5788, 91.8933],
  ['shimla', 'Shimla', 'शिमला', 31.1048, 77.1734],
  ['srinagar', 'Srinagar', 'श्रीनगर', 34.0837, 74.7973],
  ['sri-vijaya-puram', 'Sri Vijaya Puram (Port Blair)', 'श्री विजय पुरम (पोर्ट ब्लेयर)', 11.6234, 92.7265],
  ['surat', 'Surat', 'सूरत', 21.1702, 72.8311],
  ['thiruvananthapuram', 'Thiruvananthapuram', 'तिरुवनंतपुरम', 8.5241, 76.9366],
  ['varanasi', 'Varanasi', 'वाराणसी', 25.3176, 82.9739],
  ['vijayawada', 'Vijayawada', 'विजयवाड़ा', 16.5062, 80.6480],
  ['visakhapatnam', 'Visakhapatnam', 'विशाखापत्तनम', 17.6868, 83.2185]
];

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset'
});

export function indiaTime(date) {
  const fields = Object.fromEntries(clock.formatToParts(new Date(date)).map(({type, value}) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day} ${fields.hour}:${fields.minute} ${fields.timeZoneName === 'GMT+5:30' ? 'IST' : fields.timeZoneName}`;
}

export const indiaYear = new Intl.DateTimeFormat('en', {timeZone: 'Asia/Kolkata', year: 'numeric'});
