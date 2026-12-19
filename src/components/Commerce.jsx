import React, { useState } from 'react';

const emptyForm = {
  name: '',
  email: '',
  company: '',
  customerId: '',
  catalogueId: 'CAT-001',
  quantity: '1',
  currency: 'NGN',
  taxRate: '7.5',
};

async function api(path, token, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const type = response.headers.get('content-type') || '';
  if (type.includes('application/pdf')) {
    if (!response.ok) throw new Error('The quotation PDF could not be created.');
    return response.blob();
  }
  const data = await response.json();
  if (!response.ok) {
    const detail = Array.isArray(data.errors) ? data.errors.join(' ') : data.message;
    throw new Error(detail || 'The request failed.');
  }
  return data;
}

export default function Commerce() {
  const [token, setToken] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [records, setRecords] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const refresh = async (activeToken = token) => {
    const data = await api('/api/commerce', activeToken);
    setRecords(data);
    return data;
  };

  const run = async (work) => {
    setError('');
    setMessage('');
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The request failed.');
    }
  };

  const load = (event) => {
    event.preventDefault();
    run(async () => {
      await refresh(token);
      setMessage('Demonstration records loaded. These are not live customer accounts.');
    });
  };

  const createCustomer = (event) => {
    event.preventDefault();
    run(async () => {
      const data = await api('/api/commerce/customers', token, {
        method: 'POST',
        body: JSON.stringify({ name: form.name, email: form.email, company: form.company }),
      });
      await refresh();
      setMessage(data.duplicate ? `Customer ${data.customer.id} was already recorded.` : `Customer ${data.customer.id} saved.`);
    });
  };

  const createQuotation = (event) => {
    event.preventDefault();
    run(async () => {
      const current = records || await refresh();
      const customer = current.customers.find((row) => row.id === form.customerId)
        || current.customers.find((row) => row.email === form.email.trim().toLowerCase());
      if (!customer) throw new Error('Choose a saved customer before creating a quotation.');
      const data = await api('/api/commerce/quotations', token, {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          currency: form.currency,
          taxRate: Number(form.taxRate),
          lines: [{ catalogueId: form.catalogueId, quantity: Number(form.quantity) }],
        }),
      });
      await refresh();
      setMessage(`Draft quotation ${data.quotation.number} saved. It is not an invoice.`);
    });
  };

  const createInvoice = (quotationNumber) => {
    run(async () => {
      const data = await api('/api/commerce/invoices', token, {
        method: 'POST',
        body: JSON.stringify({ quotationNumber }),
      });
      await refresh();
      setMessage(`Draft invoice ${data.invoice.number} saved. No payment was taken.`);
    });
  };

  const markStatus = (number, status) => {
    run(async () => {
      await api('/api/commerce/invoices/status', token, {
        method: 'POST',
        body: JSON.stringify({ number, status }),
      });
      await refresh();
      setMessage(`Invoice ${number} is now ${status}. This does not collect money.`);
    });
  };

  const downloadPdf = (number) => {
    run(async () => {
      const blob = await api(`/api/commerce/quotations/${encodeURIComponent(number)}/pdf`, token);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${number}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(`Downloaded development PDF for ${number}.`);
    });
  };

  return (
    <div className="min-h-screen bg-neutral-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-neutral-800">Commercial demonstration</h1>
          <p className="mt-2 text-neutral-700">
            Local draft quotations and invoices for CEO Transnational Resources. Do not enter real customer records.
            Email stays off. No payment is collected.
          </p>
        </div>

        <form onSubmit={load} className="bg-white rounded-xl border border-neutral-200 p-6 space-y-3">
          <label className="block text-sm font-medium text-neutral-700" htmlFor="admin-token">
            Demonstration admin token
          </label>
          <input
            id="admin-token"
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2"
            autoComplete="off"
          />
          <button type="submit" className="bg-primary-600 text-white px-4 py-2 rounded-lg">Load records</button>
        </form>

        {error && <p role="alert" className="text-red-700">{error}</p>}
        {message && <p role="status" className="text-green-800">{message}</p>}

        <form onSubmit={createCustomer} className="bg-white rounded-xl border border-neutral-200 p-6 grid gap-3 md:grid-cols-2">
          <h2 className="md:col-span-2 text-xl font-semibold">Customer</h2>
          <label className="text-sm">Name<input name="name" value={form.name} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <label className="text-sm">Email<input name="email" value={form.email} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <label className="text-sm">Company<input name="company" value={form.company} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <div className="md:col-span-2">
            <button type="submit" className="bg-neutral-800 text-white px-4 py-2 rounded-lg">Save customer</button>
          </div>
        </form>

        <form onSubmit={createQuotation} className="bg-white rounded-xl border border-neutral-200 p-6 grid gap-3 md:grid-cols-2">
          <h2 className="md:col-span-2 text-xl font-semibold">Draft quotation</h2>
          <label className="text-sm">Customer
            <select name="customerId" value={form.customerId} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2">
              <option value="">Choose a saved customer</option>
              {(records?.customers || []).map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">Catalogue item
            <select name="catalogueId" value={form.catalogueId} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2">
              <option value="CAT-001">Business process review</option>
              <option value="CAT-002">Software implementation day</option>
              <option value="CAT-003">Monthly support retainer</option>
            </select>
          </label>
          <label className="text-sm">Quantity<input name="quantity" value={form.quantity} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <label className="text-sm">Currency
            <select name="currency" value={form.currency} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2">
              <option>NGN</option>
              <option>USD</option>
              <option>GBP</option>
              <option>EUR</option>
            </select>
          </label>
          <label className="text-sm">Tax rate<input name="taxRate" value={form.taxRate} onChange={update} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <div className="md:col-span-2">
            <button type="submit" className="bg-neutral-800 text-white px-4 py-2 rounded-lg">Save draft quotation</button>
          </div>
        </form>

        {records && (
          <section className="bg-white rounded-xl border border-neutral-200 p-6 space-y-4">
            <h2 className="text-xl font-semibold">Stored demonstration records</h2>
            <p className="text-sm text-neutral-600">
              Customers {records.report.customers}. Draft quotations {records.report.draftQuotations}. Invoices {records.report.invoices}.
            </p>
            <ul className="space-y-3">
              {records.quotations.map((quotation) => (
                <li key={quotation.number} className="border rounded-lg p-3">
                  <p className="font-medium">{quotation.number} · {quotation.currency} {quotation.total} · {quotation.status}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => downloadPdf(quotation.number)} className="border px-3 py-1 rounded-lg">Download PDF</button>
                    <button type="button" onClick={() => createInvoice(quotation.number)} className="border px-3 py-1 rounded-lg">Create draft invoice</button>
                  </div>
                </li>
              ))}
            </ul>
            <ul className="space-y-3">
              {records.invoices.map((invoice) => (
                <li key={invoice.number} className="border rounded-lg p-3">
                  <p className="font-medium">{invoice.number} · {invoice.status} · {invoice.currency} {invoice.total}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {{
                      draft: ['sent', 'cancelled'],
                      sent: ['paid', 'overdue', 'cancelled'],
                      overdue: ['paid', 'cancelled'],
                      paid: [],
                      cancelled: [],
                    }[invoice.status]?.map((status) => (
                      <button key={status} type="button" onClick={() => markStatus(invoice.number, status)} className="border px-3 py-1 rounded-lg">
                        Mark {status}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
