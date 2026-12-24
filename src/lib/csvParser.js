/**
 * Parse CSV string into array of lead objects.
 * Supports flexible header matching across standard CRM column names.
 */
export function parseCSV(csvContent) {
  const lines = csvContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim().split('\n');

  if (lines.length < 2) {
    throw new Error('CSV must contain header row and at least one data row');
  }

  const rawHeaders = parseCSVLine(lines[0]).map((h) => h.trim());
  const headers = rawHeaders.map((h) => h.toLowerCase());

  const nameAliases = ['name', 'full name', 'lead name', 'contact name'];
  const phoneAliases = ['phone', 'phone number', 'telephone', 'mobile', 'contact'];
  const emailAliases = ['email', 'email address', 'e-mail'];
  const sourceAliases = ['source', 'lead source', 'channel'];
  const serviceAliases = ['service type', 'servicetype', 'service_type', 'service', 'car interest', 'carinterest', 'interested in'];
  const companyAliases = ['company name', 'companyname', 'company_name', 'company', 'organization'];
  const revenueAliases = ['revenue', 'deal value', 'value', 'amount'];

  // Prefer exact header matches before substring matches
  const findColumn = (aliases) => {
    for (const alias of aliases) {
      const exactIdx = headers.findIndex((h) => h === alias);
      if (exactIdx !== -1) return exactIdx;
    }
    for (const alias of aliases) {
      const partialIdx = headers.findIndex((h) => h.includes(alias));
      if (partialIdx !== -1) return partialIdx;
    }
    return -1;
  };

  const nameIdx = findColumn(nameAliases);
  const phoneIdx = findColumn(phoneAliases);
  const emailIdx = findColumn(emailAliases);
  const sourceIdx = findColumn(sourceAliases);
  const serviceIdx = findColumn(serviceAliases);
  const companyIdx = findColumn(companyAliases);
  const revenueIdx = findColumn(revenueAliases);

  if (nameIdx === -1 || phoneIdx === -1 || emailIdx === -1 || sourceIdx === -1) {
    throw new Error(
      `Missing required columns. Found: ${rawHeaders.join(', ')}. ` +
      'Please ensure CSV has columns for: Name, Phone, Email, Source'
    );
  }

  const data = [];
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = parseCSVLine(line);

    if (values.length !== rawHeaders.length) {
      errors.push(`Row ${i + 1}: Column count mismatch (expected ${rawHeaders.length}, got ${values.length})`);
      continue;
    }

    const name = values[nameIdx]?.trim() || '';
    const phone = values[phoneIdx]?.trim() || '';
    const email = values[emailIdx]?.trim() || '';
    const source = values[sourceIdx]?.trim() || 'Website';
    const serviceType = serviceIdx !== -1 ? values[serviceIdx]?.trim() || 'Not specified' : 'Not specified';
    const companyName = companyIdx !== -1 ? values[companyIdx]?.trim() || 'Not specified' : 'Not specified';
    const rawRevenue = revenueIdx !== -1 ? values[revenueIdx]?.replace(/[^0-9.]/g, '') : '';
    const revenue = rawRevenue ? Number(rawRevenue) || 0 : 0;

    if (!name || name.length < 2) {
      errors.push(`Row ${i + 1}: Name must be at least 2 characters`);
      continue;
    }

    if (!phone || phone.length < 7) {
      errors.push(`Row ${i + 1}: Phone must be at least 7 characters`);
      continue;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Row ${i + 1}: Invalid email format "${email}"`);
      continue;
    }

    data.push({
      name,
      phone,
      email,
      source,
      serviceType,
      companyName,
      revenue,
    });
  }

  return { data, errors };
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current);
  return result;
}

export function generateCSVTemplate() {
  const header = 'Name,Email,Phone,Source,Service Type,Company Name,Revenue\n';
  const example1 = 'John Doe,john@example.com,9876543210,Website,Cheque Manager,Acme Manufacturing,15000\n';
  const example2 = 'Jane Smith,jane@example.com,9876543211,Facebook,GST Invoice Manager,Bright Retail,25000';

  return header + example1 + example2;
}
