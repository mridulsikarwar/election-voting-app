/**
 * Helper to parse a single CSV/TSV line with quote and delimiter handling
 */
export function parseCsvLine(text, delimiter = ',') {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += char;
    }
  }
  result.push(cur.trim());
  return result.map(s => s.replace(/^["']|["']$/g, '').trim());
}

/**
 * Normalizes campus name based on keywords
 */
export function normalizeCampus(raw, defaultCampus = 'Bengaluru Campus') {
  if (!raw) return defaultCampus;
  const lower = raw.toLowerCase().trim();
  if (lower.includes('bengaluru') || lower.includes('bangalore') || lower === 'blr') return 'Bengaluru Campus';
  if (lower.includes('noida') || lower === 'noi') return 'Noida Campus';
  if (lower.includes('lucknow') || lower === 'lko') return 'Lucknow Campus';
  if (lower.includes('pune') || lower === 'pun') return 'Pune Campus';
  if (lower.includes('patna') || lower === 'pat' || lower === 'pta') return 'Patna Campus';
  if (lower.includes('delhi') || lower === 'dli' || lower === 'del') return 'Delhi Campus';
  if (lower.includes('indore') || lower === 'ind') return 'Indore Campus';
  return raw.trim();
}

/**
 * Parses full CSV or TSV text into student objects with header auto-detection
 */
export function parseStudentCsv(csvText, defaultCampus = 'Bengaluru Campus') {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length === 0) return [];

  // Auto-detect delimiter: tabs (from copy-pasting Google Sheets) vs commas
  const firstLine = lines[0] || '';
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = tabCount > commaCount ? '\t' : ',';

  const firstLineCols = parseCsvLine(lines[0], delimiter);
  let hasHeader = false;
  const headerMap = {
    enrollment_id: -1,
    name: -1,
    email: -1,
    department: -1,
    campus: -1
  };

  firstLineCols.forEach((col, idx) => {
    const lower = col.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (lower.includes('enrol') || lower.includes('roll') || lower.includes('reg') || lower === 'id' || lower === 'studentid' || lower.includes('scholar') || lower.includes('srno')) {
      headerMap.enrollment_id = idx;
      hasHeader = true;
    } else if (lower.includes('name')) {
      headerMap.name = idx;
      hasHeader = true;
    } else if (lower.includes('email') || lower.includes('mail')) {
      headerMap.email = idx;
      hasHeader = true;
    } else if (lower.includes('school') || lower.includes('dept') || lower.includes('department') || lower.includes('branch') || lower.includes('course') || lower.includes('program')) {
      headerMap.department = idx;
      hasHeader = true;
    } else if (lower.includes('center') || lower.includes('campus') || lower.includes('location') || lower.includes('city')) {
      headerMap.campus = idx;
      hasHeader = true;
    }
  });

  const startIndex = hasHeader ? 1 : 0;
  const students = [];

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = parseCsvLine(line, delimiter);
    if (cols.length === 0) continue;

    let enrollmentId = '';
    let name = '';
    let email = '';
    let dept = '';
    let campus = '';

    if (hasHeader && headerMap.enrollment_id !== -1 && headerMap.name !== -1) {
      enrollmentId = cols[headerMap.enrollment_id] || '';
      name = cols[headerMap.name] || '';
      email = headerMap.email !== -1 ? cols[headerMap.email] || '' : '';
      dept = headerMap.department !== -1 ? cols[headerMap.department] || 'General Studies' : 'General Studies';
      campus = headerMap.campus !== -1 ? normalizeCampus(cols[headerMap.campus], defaultCampus) : defaultCampus;
    } else {
      // Positional fallback:
      if (cols.length >= 8) {
        enrollmentId = cols[0] || '';
        name = cols[1] || '';
        dept = cols[5] || 'General Studies';
        campus = normalizeCampus(cols[6], defaultCampus);
        email = cols[7] || '';
      } else {
        enrollmentId = cols[0] || '';
        name = cols[1] || '';
        email = cols[2] || '';
        dept = cols[3] || 'General Studies';
        campus = cols[4] ? normalizeCampus(cols[4], defaultCampus) : defaultCampus;
      }
    }

    if (enrollmentId && name) {
      students.push({
        enrollment_id: enrollmentId,
        name: name,
        email: email,
        department: dept,
        campus: campus || defaultCampus
      });
    }
  }

  return students;
}
