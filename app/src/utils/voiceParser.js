/**
 * Deterministic multilingual transaction parser for Credora.
 * Supports English, Hindi (hi-IN), Kannada (kn-IN), Urdu (ur-IN / ur-PK),
 * and mixed-language inputs (Hinglish, Kanglish, Urdlish).
 * Zero APIs, zero external ML — runs purely in the browser.
 */

export const VOICE_LANGUAGES = [
  {
    code: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी (hi-IN)',
    fallbacks: ['hi-IN', 'en-IN'],
    placeholder: 'e.g. Ramesh ne 2 kilo chawal 240 rupaye udhaar liya',
    examples: [
      {
        label: 'Hindi (Devanagari)',
        text: 'रमेश ने 2 किलो चावल 240 रुपये उधार लिया',
      },
      {
        label: 'Hinglish (Mixed)',
        text: 'Ramesh ne 2 kg chawal 240 rupaye udhaar liya',
      },
    ],
  },
  {
    code: 'kn-IN',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ (kn-IN)',
    fallbacks: ['kn-IN', 'en-IN'],
    placeholder: 'e.g. ರಮೇಶ್ 2 ಕೆಜಿ ಅಕ್ಕಿ 240 ರೂಪಾಯಿ ಸಾಲಕ್ಕೆ ತೆಗೆದುಕೊಂಡರು',
    examples: [
      {
        label: 'Kannada',
        text: 'ರಮೇಶ್ 2 ಕೆಜಿ ಅಕ್ಕಿ 240 ರೂಪಾಯಿ ಸಾಲಕ್ಕೆ ತೆಗೆದುಕೊಂಡರು',
      },
      {
        label: 'Kanglish (Mixed)',
        text: 'Ayesha 3 litre oil 450 rupees cash kottaru',
      },
    ],
  },
  {
    code: 'ur-IN',
    label: 'Urdu (India)',
    nativeLabel: 'اردو (ur-IN)',
    fallbacks: ['ur-IN', 'ur-PK'],
    placeholder: 'e.g. رمیش نے 2 کلو چاول 240 روپے ادھار لیا',
    examples: [
      {
        label: 'Urdu',
        text: 'رمیش نے 2 کلو چاول 240 روپے ادھار لیا',
      },
      {
        label: 'Urdlish (Mixed)',
        text: 'Imran ne 500 rupaye cash ada kiya',
      },
    ],
  },
  {
    code: 'ur-PK',
    label: 'Urdu (PK)',
    nativeLabel: 'اردو (ur-PK)',
    fallbacks: ['ur-PK', 'ur-IN'],
    placeholder: 'e.g. رمیش نے 2 کلو چاول 240 روپے ادھار لیا',
    examples: [
      {
        label: 'Urdu (PK)',
        text: 'رمیش نے 2 کلو چاول 240 روپے ادھار لیا',
      },
      {
        label: 'Urdlish (Mixed)',
        text: 'Imran ne 500 rupaye cash ada kiya',
      },
    ],
  },
  {
    code: 'en-IN',
    label: 'English / Mixed',
    nativeLabel: 'English (en-IN)',
    fallbacks: ['en-IN', 'en-US'],
    placeholder: 'e.g. Ramesh took 2 kg rice for 240 rupees on credit',
    examples: [
      {
        label: 'English Credit',
        text: 'Ramesh took 2 kg rice for 240 rupees on credit',
      },
      {
        label: 'English Paid',
        text: 'Ayesha bought 3 litre oil at 150 per litre paid by UPI',
      },
    ],
  },
]

// Normalize Devanagari (०-९), Urdu/Arabic-Indic (۰-۹ / ٠-٩), and Kannada (೦-೯) digits to ASCII
export function normalizeDigits(text) {
  return String(text || '')
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u0CE6-\u0CEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0CE6))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
}

// Known transliteration aliases for common names (especially demo customers)
const NAME_SCRIPT_ALIASES = {
  रमेश: 'Ramesh',
  ರಮೇಶ್: 'Ramesh',
  ರಮೇಶ: 'Ramesh',
  رمیش: 'Ramesh',
  आयशा: 'Ayesha',
  आएशा: 'Ayesha',
  ಆಯಿಷಾ: 'Ayesha',
  ಆಯೇಷಾ: 'Ayesha',
  آئشہ: 'Ayesha',
  عائشہ: 'Ayesha',
  इमरान: 'Imran',
  ಇಮ್ರಾನ್: 'Imran',
  عمران: 'Imran',
}

// Common unit aliases mapped to clean short display units
const UNIT_ALIASES = [
  { unit: 'kg', tokens: ['kg', 'kgs', 'kilogram', 'kilograms', 'kilo', 'kilos', 'किलो', 'किग्रा', 'केजी', 'ಕೆಜಿ', 'ಕಿಲೋ', 'کلو', 'کلوگرام'] },
  { unit: 'g', tokens: ['g', 'gm', 'gms', 'gram', 'grams', 'ग्राम', 'ಗ್ರಾಂ', 'ಗ್ರಾಮ್', 'گرام'] },
  { unit: 'litre', tokens: ['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters', 'लीटर', 'लिटर', 'ಲೀಟರ್', 'لیٹر'] },
  { unit: 'ml', tokens: ['ml', 'millilitre', 'milliliter', 'मिली', 'ಎಂಎಲ್', 'ملی'] },
  { unit: 'packet', tokens: ['packet', 'packets', 'pkt', 'pkts', 'pack', 'packs', 'पैकेट', 'ಪ್ಯಾಕೆಟ್', 'پیکٹ'] },
  { unit: 'bag', tokens: ['bag', 'bags', 'bori', 'sack', 'बोरी', 'बैग', 'ಚೀಲ', 'بوری', 'تھیلا'] },
  { unit: 'box', tokens: ['box', 'boxes', 'peti', 'carton', 'डिब्बा', 'बॉक्स', 'ಪೆಟ್ಟಿಗೆ', 'ಬಾಕ್ಸ್', 'ڈبہ', 'باکس'] },
  { unit: 'bottle', tokens: ['bottle', 'bottles', 'बोतल', 'ಬಾಟಲಿ', 'بوتل'] },
  { unit: 'dozen', tokens: ['dozen', 'doz', 'darjan', 'दर्जन', 'ಡಜನ್', 'درجن'] },
  { unit: 'pcs', tokens: ['pc', 'pcs', 'piece', 'pieces', 'unit', 'units', 'nos', 'नग', 'पीस', 'ತುಂಡು', 'ಪೀಸ್', 'عدد', 'پیس'] },
]

// Flat lookup map for unit tokens (longest first for regex safety)
const ALL_UNIT_TOKENS = UNIT_ALIASES.flatMap((entry) =>
  entry.tokens.map((token) => ({ token, unit: entry.unit })),
).sort((a, b) => b.token.length - a.token.length)

// Word numbers for spoken quantities
const WORD_NUMBERS = new Map([
  ['half', 0.5],
  ['aadha', 0.5],
  ['adha', 0.5],
  ['आधा', 0.5],
  ['ಅರ್ಧ', 0.5],
  ['آدھا', 0.5],
  ['one', 1],
  ['ek', 1],
  ['एक', 1],
  ['ಒಂದು', 1],
  ['ایک', 1],
  ['two', 2],
  ['do', 2],
  ['दो', 2],
  ['ಎರಡು', 2],
  ['دو', 2],
  ['three', 3],
  ['teen', 3],
  ['तीन', 3],
  ['ಮೂರು', 3],
  ['تین', 3],
  ['four', 4],
  ['char', 4],
  ['chaar', 4],
  ['चार', 4],
  ['ನಾಲ್ಕು', 4],
  ['چار', 4],
  ['five', 5],
  ['paanch', 5],
  ['panch', 5],
  ['पांच', 5],
  ['पाँच', 5],
  ['ಐದು', 5],
  ['پانچ', 5],
  ['six', 6],
  ['che', 6],
  ['chhah', 6],
  ['छह', 6],
  ['ಆರು', 6],
  ['چھ', 6],
  ['seven', 7],
  ['saat', 7],
  ['सात', 7],
  ['ಏಳು', 7],
  ['سات', 7],
  ['eight', 8],
  ['aath', 8],
  ['आठ', 8],
  ['ಎಂಟು', 8],
  ['آٹھ', 8],
  ['nine', 9],
  ['nau', 9],
  ['नौ', 9],
  ['ಒಂಬತ್ತು', 9],
  ['نو', 9],
  ['ten', 10],
  ['das', 10],
  ['दस', 10],
  ['ಹತ್ತು', 10],
  ['دس', 10],
])

// Currency tokens
const CURRENCY_TOKENS = [
  'rupees', 'rupee', 'rupaiye', 'rupaye', 'rupay', 'rupaiya', 'rupya', 'rs.', 'rs', 'inr', '₹',
  'रुपये', 'रुपए', 'रुपया', 'रु.', 'रु',
  'ರೂಪಾಯಿ', 'ರೂಪಾಯಿಗಳು', 'ರೂ.', 'ರೂ',
  'روپے', 'روپیہ', 'روپئے',
]

// Credit status keywords
const CREDIT_KEYWORDS = [
  'on credit', 'credit', 'udhaar', 'udhar', 'udhari', 'baaki', 'baki', 'bakaya', 'due',
  'pending', 'on account', 'pay later', 'later', 'unpaid',
  'उधार', 'उधारी', 'बाकी', 'खाता', 'बकाया', 'क्रेडिट',
  'ಸಾಲಕ್ಕೆ', 'ಸಾಲ', 'ಬಾಕಿ', 'ಖಾತೆ', 'ಕ್ರೆಡಿಟ್',
  'ادھار', 'باقی', 'بقایا', 'کھاتہ', 'کریڈٹ',
]

// Paid status keywords
const PAID_KEYWORDS = [
  'paid', 'cash', 'settled', 'full payment', 'payment done', 'received', 'gpay',
  'google pay', 'phonepe', 'paytm', 'upi', 'bank transfer', 'neft', 'cheque', 'check',
  'de diya', 'diya', 'diye', 'bhugtan', 'nagad', 'naqad', 'wasool', 'ada kiya', 'ada',
  'नकद', 'नगद', 'दिया', 'दिए', 'भुगतान', 'पैसे दिए', 'चुकाया', 'जमा', 'यूपीआई', 'कैश',
  'ನಗದು', 'ಕೊಟ್ಟರು', 'ಕೊಟ್ಟಿದ್ದಾರೆ', 'ಪಾವತಿ', 'ಪಾವತಿಸಿದರು', 'ಜಮೆ', 'ಕ್ಯಾಶ್', 'ಯುಪಿಐ',
  'نقد', 'ادا', 'دیا', 'دیے', 'وصول', 'بھگتان', 'کیش', 'یو پی آئی', 'جمع',
]

// Confirmed / Disputed optional keywords
const CONFIRMED_KEYWORDS = ['confirmed', 'verified', 'confirm', 'पक्का', 'कन्फर्म', 'ದೃಢಪಟ್ಟಿದೆ', 'تصدیق']
const DISPUTED_KEYWORDS = ['disputed', 'dispute', 'mismatch', 'wrong bill', 'विवाद', 'गलत', 'ತಕರಾರು', 'متنازعہ', 'غلط']

// Payment-only verbs (when customer is settling balance rather than buying an item)
const PAYMENT_ONLY_KEYWORDS = [
  'paid back', 'settled balance', 'payment received', 'jama kiya', 'jama', 'sent payment',
  'gave cash', 'paid rs', 'paid rupees', 'paid ₹', 'ne diya', 'paid',
  'जमा किया', 'भुगतान किया', 'पैसे दिए', 'वापस दिया',
  'ಪಾವತಿಸಿದರು', 'ಜಮೆ ಮಾಡಿದರು', 'ಹಣ ಕೊಟ್ಟರು',
  'ادا کیا', 'ادا کیے', 'پیسے دیے', 'جمع کرائے',
]

// Common grocery / retail item dictionary for clean display & high confidence
const ITEM_DICTIONARY = [
  // Multi-word / English / transliterated / native -> English canonical label
  { label: 'cooking oil', tokens: ['cooking oil', 'sunflower oil', 'mustard oil', 'oil', 'tel', 'तेल', 'ಎಣ್ಣೆ', 'تیل'] },
  { label: 'rice', tokens: ['basmati rice', 'rice', 'chawal', 'chaval', 'chaawal', 'चावल', 'ಅಕ್ಕಿ', 'چاول'] },
  { label: 'sugar', tokens: ['sugar', 'cheeni', 'chini', 'shakkar', 'चीनी', 'शक्कर', 'ಸಕ್ಕರೆ', 'چینی', 'شکر'] },
  { label: 'wheat flour', tokens: ['wheat flour', 'flour', 'atta', 'aata', 'आटा', 'ಹಿಟ್ಟು', 'گندم', 'آٹا'] },
  { label: 'milk', tokens: ['milk', 'doodh', 'dudh', 'दूध', 'ಹಾಲು', 'دودھ'] },
  { label: 'tea', tokens: ['tea powder', 'tea', 'chai patti', 'chai', 'चाय', 'ಚಹಾ', 'چائے'] },
  { label: 'coffee', tokens: ['coffee', 'कॉफी', 'ಕಾಫಿ', 'کافی'] },
  { label: 'salt', tokens: ['salt', 'namak', 'नमक', 'ಉಪ್ಪು', 'نمک'] },
  { label: 'dal', tokens: ['toor dal', 'moong dal', 'chana dal', 'dal', 'daal', 'lentils', 'दाल', 'ಬೇಳೆ', 'دال'] },
  { label: 'ghee', tokens: ['ghee', 'घी', 'ತುಪ್ಪ', 'گھی'] },
  { label: 'butter', tokens: ['butter', 'makkhan', 'मक्खन', 'ಬೆಣ್ಣೆ', 'مکھن'] },
  { label: 'soap', tokens: ['soap', 'sabun', 'साबुन', 'ಸಾಬೂನು', 'صابن'] },
  { label: 'detergent', tokens: ['detergent', 'washing powder', 'surf', 'डिटर्जेंट', 'ಡಿಟರ್ಜೆಂಟ್', 'ڈیٹرجنٹ'] },
  { label: 'biscuits', tokens: ['biscuits', 'biscuit', 'बिस्किट', 'ಬಿಸ್ಕತ್ತು', 'بسکٹ'] },
  { label: 'bread', tokens: ['bread', 'ब्रेड', 'ಬ್ರೆಡ್', 'بریڈ', 'ڈبل روٹی'] },
  { label: 'eggs', tokens: ['eggs', 'egg', 'ande', 'anda', 'अंडे', 'अंडा', 'ಮೊಟ್ಟೆ', 'انڈے', 'انڈا'] },
  { label: 'spices', tokens: ['masala', 'spices', 'spice', 'turmeric', 'haldi', 'chilli', 'mirch', 'मसाला', 'हल्दी', 'ಮಸಾಲೆ', 'ಅರಿಶಿನ', 'مصالحہ', 'ہلدی'] },
  { label: 'cement', tokens: ['cement', 'सीमेंट', 'ಸಿಮೆಂಟ್', 'سیمنٹ'] },
  { label: 'paint', tokens: ['paint', 'पेंट', 'ಪೇಂಟ್', 'پینٹ'] },
  { label: 'hardware', tokens: ['nails', 'screws', 'pipe', 'wire', 'bulb', 'switch', 'cable', 'tool', 'tools'] },
]

// Tokens that should never be treated as customer names or items
const STOP_WORDS = new Set([
  'took', 'taken', 'take', 'bought', 'buy', 'purchased', 'purchase', 'ordered', 'order',
  'got', 'give', 'gave', 'given', 'paid', 'pay', 'paying', 'sent', 'received', 'settled',
  'for', 'of', 'on', 'in', 'at', 'by', 'to', 'from', 'with', 'and', 'per', 'each', 'total',
  'worth', 'amount', 'price', 'rate', 'cost', 'bill', 'invoice', 'credit', 'cash', 'upi',
  'gpay', 'phonepe', 'paytm', 'neft', 'cheque', 'bank', 'transfer', 'rs', 'inr', 'rupee',
  'rupees', 'rupaye', 'rupaiye', 'udhaar', 'udhar', 'baaki', 'baki', 'diya', 'diye',
  'liya', 'liye', 'lia', 'ne', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'par', 'kottaru',
  'kodutharu', 'tegedukondaru', 'kondaru', 'saala', 'saalakke', 'haagu', 'matthu', 'ada', 'kiya',
  'लिए', 'लिया', 'दिया', 'दिए', 'ने', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'रुपये', 'रुपए',
  'तेगेदुकोंडरु', 'ತೆಗೆದುಕೊಂಡರು', 'ಕೊಂಡರು', 'ಕೊಟ್ಟರು', 'ರೂಪಾಯಿ', 'ಸಾಲಕ್ಕೆ', 'ಸಾಲ', 'ಬಾಕಿ',
  'نے', 'لیا', 'لیے', 'دیا', 'دیے', 'کی', 'کا', 'کے', 'کو', 'سے', 'میں', 'پر', 'روپے', 'ادھار', 'ادا',
])

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function includesKeyword(textLower, keywords) {
  return keywords.some((kw) => {
    const k = kw.toLowerCase()
    if (/^[a-z0-9\s.]+$/.test(k)) {
      const pattern = new RegExp(`(^|\\s|[,;:!?])${escapeRegex(k)}($|\\s|[,;:!?])`, 'i')
      return pattern.test(textLower)
    }
    return textLower.includes(k)
  })
}

function capitalizeWord(word) {
  if (!word) return ''
  if (/^[a-zA-Z]/.test(word)) {
    return word.charAt(0).toUpperCase() + word.slice(1)
  }
  return word
}

function normalizeTextForMatching(text) {
  let result = normalizeDigits(text).trim()
  // Normalize common punctuation spacing
  result = result.replace(/[।،؛]/g, ' ')
  result = result.replace(/₹\s*/g, '₹ ')
  result = result.replace(/,/g, '')
  return result.replace(/\s+/g, ' ').trim()
}

function extractCustomer(text, existingCustomers = []) {
  const lower = text.toLowerCase()

  // 1. Check native-script name aliases first
  for (const [alias, canonical] of Object.entries(NAME_SCRIPT_ALIASES)) {
    if (text.includes(alias)) {
      const matched = existingCustomers.find(
        (c) => c.name.toLowerCase() === canonical.toLowerCase(),
      )
      return {
        customerId: matched?.id || '',
        customerName: matched?.name || canonical,
        matchedExisting: Boolean(matched),
        confidence: 'high',
      }
    }
  }

  // 2. Match existing customer names directly (longest first)
  const sortedCustomers = [...existingCustomers].sort(
    (a, b) => b.name.length - a.name.length,
  )
  for (const customer of sortedCustomers) {
    const nameLower = customer.name.toLowerCase().trim()
    if (!nameLower) continue
    const firstWord = nameLower.split(/\s+/)[0]
    if (
      lower.includes(nameLower) ||
      (firstWord.length >= 3 && new RegExp(`(^|\\s)${escapeRegex(firstWord)}($|\\s)`, 'i').test(lower))
    ) {
      return {
        customerId: customer.id,
        customerName: customer.name,
        matchedExisting: true,
        confidence: 'high',
      }
    }
  }

  // 3. Heuristic: leading token(s) before transaction verb / postposition (e.g. "Suresh took ...", "Suresh ne ...")
  const verbMatch = text.match(
    /^([^\d₹]+?)\s+(?:took|bought|purchased|ordered|got|paid|gave|sent|ne|ने|نے|ಕೊಂಡರು|ತೆಗೆದುಕೊಂಡರು|ಕೊಟ್ಟರು|ಪಾವತಿಸಿದರು)\b/i,
  )
  if (verbMatch) {
    const candidate = verbMatch[1]
      .replace(/^(mr\.?|mrs\.?|ms\.?|shri|sri)\s+/i, '')
      .trim()
    const cleanWords = candidate
      .split(/\s+/)
      .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()))
      .slice(0, 2)
    if (cleanWords.length > 0) {
      return {
        customerId: '',
        customerName: cleanWords.map(capitalizeWord).join(' '),
        matchedExisting: false,
        confidence: 'medium',
      }
    }
  }

  // 4. Fallback: first non-stop word if it looks like a proper name
  const tokens = text.split(/\s+/)
  const firstToken = tokens[0]?.replace(/[.,:;!?]/g, '') || ''
  if (
    firstToken &&
    !/^\d/.test(firstToken) &&
    firstToken !== '₹' &&
    !STOP_WORDS.has(firstToken.toLowerCase()) &&
    !ALL_UNIT_TOKENS.some((u) => u.token === firstToken.toLowerCase())
  ) {
    return {
      customerId: '',
      customerName: capitalizeWord(firstToken),
      matchedExisting: false,
      confidence: 'low',
    }
  }

  return {
    customerId: '',
    customerName: '',
    matchedExisting: false,
    confidence: 'none',
  }
}

function extractQuantityAndUnit(text) {
  // Build unit alternation sorted longest first
  const unitPattern = ALL_UNIT_TOKENS.map((u) => escapeRegex(u.token)).join('|')

  // Numeric qty + unit (e.g. "2 kg", "2.5kg", "500 g", "2 किलो", "2 ಕೆಜಿ", "2 کلو")
  const qtyRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${unitPattern})(?=$|\\s|[,.;:!?])`, 'i')
  const match = text.match(qtyRegex)
  if (match) {
    const qty = Number(match[1])
    const rawUnit = match[2].toLowerCase()
    const unitInfo = ALL_UNIT_TOKENS.find((u) => u.token.toLowerCase() === rawUnit)
    if (Number.isFinite(qty) && qty > 0) {
      return {
        quantity: qty,
        unit: unitInfo?.unit || rawUnit,
        rawSpan: match[0],
        confidence: 'high',
      }
    }
  }

  // Word number + unit (e.g. "two kg", "half litre", "do kilo")
  for (const [word, num] of WORD_NUMBERS.entries()) {
    const wordQtyRegex = new RegExp(
      `(?:^|\\s)${escapeRegex(word)}\\s+(${unitPattern})(?=$|\\s|[,.;:!?])`,
      'i',
    )
    const wm = text.match(wordQtyRegex)
    if (wm) {
      const rawUnit = wm[1].toLowerCase()
      const unitInfo = ALL_UNIT_TOKENS.find((u) => u.token.toLowerCase() === rawUnit)
      return {
        quantity: num,
        unit: unitInfo?.unit || rawUnit,
        rawSpan: wm[0].trim(),
        confidence: 'high',
      }
    }
  }

  return {
    quantity: '',
    unit: 'pcs',
    rawSpan: '',
    confidence: 'none',
  }
}

function extractItem(text, qtyInfo, customerName) {
  const lower = text.toLowerCase()

  // 1. Dictionary lookup (multi-word / native / transliterated)
  for (const entry of ITEM_DICTIONARY) {
    const sortedTokens = [...entry.tokens].sort((a, b) => b.length - a.length)
    for (const token of sortedTokens) {
      if (includesKeyword(lower, [token])) {
        return { item: entry.label, confidence: 'high' }
      }
    }
  }

  // 2. Heuristic: extract words right after qty+unit (up to "for"/number/currency/stop word)
  if (qtyInfo.rawSpan) {
    const idx = text.indexOf(qtyInfo.rawSpan)
    if (idx !== -1) {
      const after = text.slice(idx + qtyInfo.rawSpan.length).trim()
      const candidateWords = []
      for (const word of after.split(/\s+/)) {
        const clean = word.replace(/[.,:;!?]/g, '')
        const wl = clean.toLowerCase()
        if (!clean) continue
        if (/^\d/.test(clean) || clean === '₹') break
        if (STOP_WORDS.has(wl)) break
        if (CURRENCY_TOKENS.includes(wl)) break
        candidateWords.push(clean)
        if (candidateWords.length >= 3) break
      }
      if (candidateWords.length > 0) {
        return { item: candidateWords.join(' '), confidence: 'medium' }
      }
    }
  }

  // 3. Fallback: English verb + item without explicit unit ("bought soap for 50")
  const verbItemMatch = text.match(/\b(?:took|bought|purchased|ordered)\s+([a-zA-Z\s]{2,28}?)(?:\s+(?:for|at|worth|on|by|paid|credit|cash|rs|₹|\d))/i)
  if (verbItemMatch) {
    const cleaned = verbItemMatch[1]
      .split(/\s+/)
      .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()) && w.toLowerCase() !== (customerName || '').toLowerCase())
      .join(' ')
      .trim()
    if (cleaned) {
      return { item: cleaned, confidence: 'medium' }
    }
  }

  return { item: '', confidence: 'none' }
}

function extractAmounts(text, qtyInfo) {
  const lower = text.toLowerCase()
  const currencyAlt = CURRENCY_TOKENS.map(escapeRegex).join('|')
  const unitAlt = ALL_UNIT_TOKENS.map((u) => escapeRegex(u.token)).join('|')

  // Check explicit "per unit" / "each" pricing first: e.g. "at 120 per kg", "120 each", "₹80/kg"
  const perUnitRegex = new RegExp(
    `(?:at|@|rate)?\\s*(?:${currencyAlt})?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:${currencyAlt})?\\s*(?:per|/|each|a)\\s*(?:${unitAlt}|piece|unit|item)?`,
    'i',
  )
  const perUnitMatch = text.match(perUnitRegex)

  // Check explicit currency amount: "240 rupees", "₹240", "rs 240", "240 रुपये", "240 ರೂಪಾಯಿ", "240 روپے"
  const curBefore = new RegExp(`(?:${currencyAlt})\\s*(\\d+(?:\\.\\d+)?)`, 'i')
  const curAfter = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${currencyAlt})`, 'i')
  const beforeMatch = text.match(curBefore)
  const afterMatch = text.match(curAfter)

  const qtyNumber = Number(qtyInfo.quantity) || 0

  // Check if the sentence explicitly says "per" / "each" around the matched number
  const isPerUnitExplicit =
    Boolean(perUnitMatch) &&
    /(?:per|each|\/)\s*/i.test(perUnitMatch[0]) &&
    !includesKeyword(lower, ['total'])

  if (isPerUnitExplicit) {
    const unitPrice = Number(perUnitMatch[1])
    if (Number.isFinite(unitPrice) && unitPrice > 0) {
      const totalAmount = qtyNumber > 0 ? Math.round(unitPrice * qtyNumber * 100) / 100 : unitPrice
      return {
        unitPrice,
        totalAmount,
        pricingMode: 'unit',
        confidence: 'high',
      }
    }
  }

  // Prefer explicit currency match for total amount
  const totalCandidate = beforeMatch?.[1] || afterMatch?.[1]
  if (totalCandidate) {
    const totalAmount = Number(totalCandidate)
    if (Number.isFinite(totalAmount) && totalAmount > 0) {
      const unitPrice = qtyNumber > 0 ? Math.round((totalAmount / qtyNumber) * 100) / 100 : totalAmount
      return {
        unitPrice,
        totalAmount,
        pricingMode: 'total',
        confidence: 'high',
      }
    }
  }

  // Fallback: remove qty+unit span, then take remaining number (prefer largest / after "for")
  const textWithoutQty = qtyInfo.rawSpan ? text.replace(qtyInfo.rawSpan, ' ') : text
  const forMatch = textWithoutQty.match(/\b(?:for|total|amount|bill|worth)\s+(\d+(?:\.\d+)?)\b/i)
  if (forMatch) {
    const totalAmount = Number(forMatch[1])
    if (Number.isFinite(totalAmount) && totalAmount > 0) {
      const unitPrice = qtyNumber > 0 ? Math.round((totalAmount / qtyNumber) * 100) / 100 : totalAmount
      return {
        unitPrice,
        totalAmount,
        pricingMode: 'total',
        confidence: 'high',
      }
    }
  }

  const remainingNumbers = [...textWithoutQty.matchAll(/\b(\d+(?:\.\d+)?)\b/g)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n > 0)

  if (remainingNumbers.length > 0) {
    const totalAmount = remainingNumbers[remainingNumbers.length - 1]
    const unitPrice = qtyNumber > 0 ? Math.round((totalAmount / qtyNumber) * 100) / 100 : totalAmount
    return {
      unitPrice,
      totalAmount,
      pricingMode: 'total',
      confidence: 'medium',
    }
  }

  return {
    unitPrice: '',
    totalAmount: '',
    pricingMode: 'total',
    confidence: 'none',
  }
}

function extractPaymentMethod(textLower, status) {
  if (includesKeyword(textLower, ['gpay', 'google pay', 'phonepe', 'paytm', 'upi', 'यूपीआई', 'ಯುಪಿಐ', 'یو پی آئی'])) {
    return 'UPI'
  }
  if (includesKeyword(textLower, ['bank', 'neft', 'imps', 'rtgs', 'transfer'])) {
    return 'Bank Transfer'
  }
  if (includesKeyword(textLower, ['cheque', 'check'])) {
    return 'Cheque'
  }
  if (includesKeyword(textLower, ['cash', 'nagad', 'naqad', 'नकद', 'नगद', 'कैश', 'ನಗದು', 'ಕ್ಯಾಶ್', 'نقد', 'کیش'])) {
    return 'Cash'
  }
  return status === 'Paid' || status === 'Confirmed' ? 'Cash' : 'Pending'
}

function extractStatusAndType(textLower, item) {
  let status = 'Credit'
  let statusConfidence = 'low'

  if (includesKeyword(textLower, DISPUTED_KEYWORDS)) {
    status = 'Disputed'
    statusConfidence = 'high'
  } else if (includesKeyword(textLower, CREDIT_KEYWORDS)) {
    status = 'Credit'
    statusConfidence = 'high'
  } else if (includesKeyword(textLower, CONFIRMED_KEYWORDS)) {
    status = 'Confirmed'
    statusConfidence = 'high'
  } else if (includesKeyword(textLower, PAID_KEYWORDS)) {
    status = 'Paid'
    statusConfidence = 'high'
  }

  // Decide sale vs payment-only entry
  const isSaleVerb = includesKeyword(textLower, [
    'took', 'bought', 'purchased', 'ordered', 'liya', 'liye', 'लिया', 'ತೆಗೆದುಕೊಂಡರು', 'ಕೊಂಡರು', 'لیا',
  ])
  const looksLikePaymentOnly =
    !item &&
    !isSaleVerb &&
    status !== 'Credit' &&
    includesKeyword(textLower, PAYMENT_ONLY_KEYWORDS)

  const type = looksLikePaymentOnly ? 'payment' : 'sale'
  const paymentMethod = extractPaymentMethod(textLower, status)

  return {
    type,
    status,
    statusConfidence,
    paymentMethod,
  }
}

export function parseVoiceTransaction(rawText, existingCustomers = []) {
  const normalized = normalizeTextForMatching(rawText)
  if (!normalized) {
    return null
  }

  const lower = normalized.toLowerCase()
  const customer = extractCustomer(normalized, existingCustomers)
  const qty = extractQuantityAndUnit(normalized)
  const itemInfo = extractItem(normalized, qty, customer.customerName)
  const amountInfo = extractAmounts(normalized, qty)
  const statusInfo = extractStatusAndType(lower, itemInfo.item)

  const warnings = []
  if (!customer.customerName) {
    warnings.push('Could not detect a customer name — please select or enter one.')
  } else if (!customer.matchedExisting) {
    warnings.push(`"${customer.customerName}" is not in your customer list yet (can be created on save).`)
  }
  if (amountInfo.totalAmount === '') {
    warnings.push('Could not detect an amount — please enter the total or unit price.')
  }
  if (statusInfo.statusConfidence === 'low') {
    warnings.push('No payment keyword detected — defaulted to Credit. Please verify Paid vs Credit.')
  }
  if (statusInfo.type === 'sale' && !itemInfo.item) {
    warnings.push('Item name was not clearly detected — you can add it below.')
  }

  return {
    rawText: rawText.trim(),
    normalizedText: normalized,
    customerId: customer.customerId,
    customerName: customer.customerName,
    matchedExistingCustomer: customer.matchedExisting,
    customerConfidence: customer.confidence,
    type: statusInfo.type,
    item: itemInfo.item,
    itemConfidence: itemInfo.confidence,
    quantity: qty.quantity,
    unit: qty.unit,
    quantityConfidence: qty.confidence,
    unitPrice: amountInfo.unitPrice,
    totalAmount: amountInfo.totalAmount,
    pricingMode: amountInfo.pricingMode,
    amountConfidence: amountInfo.confidence,
    status: statusInfo.status,
    statusConfidence: statusInfo.statusConfidence,
    paymentMethod: statusInfo.paymentMethod,
    warnings,
  }
}

export function buildParsedDescription({ type, item, quantity, unit, unitPrice, totalAmount }) {
  if (type === 'payment') {
    return item ? `Payment: ${item}` : 'Payment received via quick entry'
  }
  const parts = []
  if (quantity && Number(quantity) > 0) {
    parts.push(`${quantity} ${unit || 'pcs'}`)
  }
  if (item && item.trim()) {
    parts.push(item.trim())
  }
  if (parts.length === 0) return 'Quick ledger entry'
  if (unitPrice && Number(unitPrice) > 0 && quantity && Number(quantity) > 0 && Number(unitPrice) !== Number(totalAmount)) {
    return `${parts.join(' ')} @ ₹${Number(unitPrice).toLocaleString('en-IN')}/${unit || 'pcs'}`
  }
  return parts.join(' ')
}
