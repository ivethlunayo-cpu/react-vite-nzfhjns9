import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const DEFAULT_COMPANY = {
  nombre: 'Tu Distribuidora de Flores',
  contacto: 'WhatsApp: 998 000 0000',
  direccion: 'Cancún, Quintana Roo',
  notas: 'Precios sujetos a cambio sin previo aviso.',
  logo: '',
};

const DEFAULT_FLOWERS = [
  { id: 'rosa-playa', nombre: 'Rosa Playa', unidad: 'Paquete' },
  { id: 'lisianthus', nombre: 'Lisianthus', unidad: 'Manojo' },
  { id: 'hortensia', nombre: 'Hortensia', unidad: 'Tallo' },
  { id: 'clavel-premium', nombre: 'Clavel Premium', unidad: 'Manojo' },
  {
    id: 'orquidea-phalaenopsis',
    nombre: 'Orquídea Phalaenopsis',
    unidad: 'Tallo',
  },
  { id: 'ranunculo', nombre: 'Ranúnculo', unidad: 'Manojo' },
];

const STORAGE_KEYS = {
  company: 'prefactura_company_v1',
  flowers: 'prefactura_flowers_v1',
  folio: 'prefactura_last_folio_v1',
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function money(value) {
  const n = Number(value || 0);
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(n);
}

function getNextFolio(peekOnly = false) {
  const last = Number(localStorage.getItem(STORAGE_KEYS.folio) || 0);
  const next = last + 1;
  if (!peekOnly) localStorage.setItem(STORAGE_KEYS.folio, String(next));
  return `FL-${String(next).padStart(4, '0')}`;
}

function numberToSpanishWords(n) {
  const unidades = [
    '',
    'uno',
    'dos',
    'tres',
    'cuatro',
    'cinco',
    'seis',
    'siete',
    'ocho',
    'nueve',
  ];
  const especiales = [
    'diez',
    'once',
    'doce',
    'trece',
    'catorce',
    'quince',
    'dieciséis',
    'diecisiete',
    'dieciocho',
    'diecinueve',
  ];
  const decenas = [
    '',
    '',
    'veinte',
    'treinta',
    'cuarenta',
    'cincuenta',
    'sesenta',
    'setenta',
    'ochenta',
    'noventa',
  ];
  const centenas = [
    '',
    'ciento',
    'doscientos',
    'trescientos',
    'cuatrocientos',
    'quinientos',
    'seiscientos',
    'setecientos',
    'ochocientos',
    'novecientos',
  ];

  if (n === 0) return 'cero';
  if (n === 100) return 'cien';

  const convertirMenorDeMil = (num) => {
    if (num === 0) return '';
    if (num < 10) return unidades[num];
    if (num < 20) return especiales[num - 10];
    if (num < 30) return num === 20 ? 'veinte' : `veinti${unidades[num - 20]}`;
    if (num < 100) {
      const d = Math.floor(num / 10);
      const r = num % 10;
      return r === 0 ? decenas[d] : `${decenas[d]} y ${unidades[r]}`;
    }
    const c = Math.floor(num / 100);
    const r = num % 100;
    return r === 0 ? centenas[c] : `${centenas[c]} ${convertirMenorDeMil(r)}`;
  };

  const convertir = (num) => {
    if (num < 1000) return convertirMenorDeMil(num);
    if (num < 1000000) {
      const miles = Math.floor(num / 1000);
      const resto = num % 1000;
      const milesTexto =
        miles === 1 ? 'mil' : `${convertirMenorDeMil(miles)} mil`;
      return resto ? `${milesTexto} ${convertirMenorDeMil(resto)}` : milesTexto;
    }
    if (num < 1000000000) {
      const millones = Math.floor(num / 1000000);
      const resto = num % 1000000;
      const millonesTexto =
        millones === 1 ? 'un millón' : `${convertir(millones)} millones`;
      return resto ? `${millonesTexto} ${convertir(resto)}` : millonesTexto;
    }
    return String(num);
  };

  return convertir(n).replace(/\s+/g, ' ').trim();
}

function moneyToWords(value) {
  const amount = Number(value || 0);
  const entero = Math.floor(amount);
  const centavos = Math.round((amount - entero) * 100);
  const letras = numberToSpanishWords(entero);
  return `${letras.toUpperCase()} PESOS ${String(centavos).padStart(
    2,
    '0'
  )}/100 M.N.`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function buildEmptyItem() {
  return {
    id: crypto.randomUUID(),
    flowerId: '',
    producto: '',
    unidad: '',
    cantidad: 1,
    precio: '',
  };
}

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f5f5f5',
    padding: '20px',
    fontFamily: 'Arial, sans-serif',
    color: '#222',
  },
  wrap: {
    maxWidth: '1400px',
    margin: '0 auto',
    display: 'grid',
    gridTemplateColumns: '2fr 1fr',
    gap: '24px',
  },
  card: {
    background: '#fff',
    borderRadius: '24px',
    boxShadow: '0 8px 28px rgba(0,0,0,0.08)',
    overflow: 'hidden',
  },
  cardHeader: {
    padding: '24px 24px 12px',
    borderBottom: '1px solid #eee',
  },
  cardBody: {
    padding: '24px',
  },
  headerRow: {
    display: 'flex',
    gap: '16px',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
  },
  title: {
    margin: 0,
    fontSize: '28px',
    fontWeight: 700,
  },
  subtitle: {
    marginTop: '8px',
    color: '#666',
    fontSize: '14px',
  },
  buttonRow: {
    display: 'flex',
    gap: '10px',
    flexWrap: 'wrap',
  },
  btn: {
    border: '1px solid #ddd',
    background: '#fff',
    borderRadius: '16px',
    padding: '12px 16px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  btnPrimary: {
    border: '1px solid #111',
    background: '#111',
    color: '#fff',
    borderRadius: '16px',
    padding: '12px 16px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  grid4: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: '16px',
    marginBottom: '24px',
  },
  field: { display: 'flex', flexDirection: 'column', gap: '8px' },
  label: { fontSize: '14px', fontWeight: 600 },
  input: {
    width: '100%',
    border: '1px solid #ddd',
    borderRadius: '16px',
    padding: '12px 14px',
    fontSize: '14px',
    boxSizing: 'border-box',
  },
  tableWrap: {
    overflowX: 'auto',
    border: '1px solid #eee',
    borderRadius: '24px',
    background: '#fff',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: '900px',
  },
  th: {
    textAlign: 'left',
    padding: '14px',
    borderBottom: '1px solid #eee',
    fontSize: '13px',
    background: '#fafafa',
  },
  td: {
    padding: '12px 14px',
    borderBottom: '1px solid #f1f1f1',
    verticalAlign: 'top',
  },
  totalBox: {
    background: '#111',
    color: '#fff',
    borderRadius: '24px',
    padding: '20px',
    maxWidth: '420px',
    marginLeft: 'auto',
  },
  tiny: { fontSize: '12px', color: '#888' },
  badge: {
    border: '1px solid #ddd',
    padding: '4px 10px',
    borderRadius: '999px',
    fontSize: '12px',
    color: '#666',
  },
};

export default function App() {
  const [company, setCompany] = useState(DEFAULT_COMPANY);
  const [flowers, setFlowers] = useState(DEFAULT_FLOWERS);
  const [cliente, setCliente] = useState('Cliente de prueba');
  const [fecha, setFecha] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [folio, setFolio] = useState(() => getNextFolio(true));
  const [condiciones, setCondiciones] = useState(
    'Entrega sujeta a disponibilidad. Vigencia de esta prefactura: 24 horas.'
  );
  const [items, setItems] = useState([
    {
      id: crypto.randomUUID(),
      flowerId: 'rosa-playa',
      producto: 'Rosa Playa',
      unidad: 'Paquete',
      cantidad: 3,
      precio: 450,
    },
    {
      id: crypto.randomUUID(),
      flowerId: 'lisianthus',
      producto: 'Lisianthus',
      unidad: 'Manojo',
      cantidad: 2,
      precio: 380,
    },
  ]);
  const [newFlower, setNewFlower] = useState({ nombre: '', unidad: 'Paquete' });

  useEffect(() => {
    setCompany(loadJson(STORAGE_KEYS.company, DEFAULT_COMPANY));
    setFlowers(loadJson(STORAGE_KEYS.flowers, DEFAULT_FLOWERS));
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.company, JSON.stringify(company));
  }, [company]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.flowers, JSON.stringify(flowers));
  }, [flowers]);

  const enrichedItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        subtotal: Number(item.cantidad || 0) * Number(item.precio || 0),
      })),
    [items]
  );

  const total = useMemo(
    () => enrichedItems.reduce((acc, item) => acc + item.subtotal, 0),
    [enrichedItems]
  );
  const totalEnLetras = useMemo(() => moneyToWords(total), [total]);

  const addRow = () => setItems((prev) => [...prev, buildEmptyItem()]);
  const removeRow = (id) =>
    setItems((prev) => prev.filter((item) => item.id !== id));
  const updateRow = (id, patch) =>
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );

  const onSelectFlower = (id, flowerId) => {
    const flower = flowers.find((f) => f.id === flowerId);
    updateRow(id, {
      flowerId,
      producto: flower?.nombre || '',
      unidad: flower?.unidad || '',
    });
  };

  const addFlowerToCatalog = () => {
    const nombre = newFlower.nombre.trim();
    const unidad = newFlower.unidad.trim();
    if (!nombre || !unidad) return;
    const id = nombre
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-');
    if (flowers.some((f) => f.id === id)) return;
    setFlowers((prev) => [...prev, { id, nombre, unidad }]);
    setNewFlower({ nombre: '', unidad: 'Paquete' });
  };

  const handleLogoUpload = async (file) => {
    if (!file) return;
    const base64 = await fileToBase64(file);
    setCompany((prev) => ({ ...prev, logo: base64 }));
  };

  const nuevaPrefactura = () => {
    setFolio(getNextFolio(true));
    setFecha(new Date().toISOString().slice(0, 10));
    setCliente('');
    setCondiciones(
      'Entrega sujeta a disponibilidad. Vigencia de esta prefactura: 24 horas.'
    );
    setItems([buildEmptyItem()]);
  };

  const confirmarEmision = () => {
    const issuedFolio = getNextFolio(false);
    setFolio(issuedFolio);
    return issuedFolio;
  };

  const exportPdf = () => {
    const issuedFolio = confirmarEmision();
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'letter',
    });

    if (company.logo) {
      try {
        doc.addImage(company.logo, 'PNG', 40, 34, 70, 70);
      } catch {}
    }

    doc.setFontSize(18);
    doc.text(company.nombre || 'Distribuidora', 130, 55);
    doc.setFontSize(10);
    doc.text(company.contacto || '', 130, 72);
    doc.text(company.direccion || '', 130, 87);

    doc.setFontSize(16);
    doc.text('Prefactura / Nota de venta', 40, 135);
    doc.setFontSize(10);
    doc.text(`Folio: ${issuedFolio}`, 430, 120);
    doc.text(`Fecha: ${fecha}`, 430, 135);
    doc.text(`Cliente: ${cliente || 'Sin nombre'}`, 40, 160);

    autoTable(doc, {
      startY: 180,
      head: [['Producto', 'Unidad', 'Cantidad', 'Precio', 'Subtotal']],
      body: enrichedItems
        .filter((item) => item.producto)
        .map((item) => [
          item.producto,
          item.unidad || '-',
          String(item.cantidad || 0),
          money(item.precio),
          money(item.subtotal),
        ]),
      styles: { fontSize: 10, cellPadding: 6 },
      headStyles: { fillColor: [30, 30, 30] },
      theme: 'striped',
    });

    const finalY = doc.lastAutoTable?.finalY || 220;
    doc.setFontSize(12);
    doc.text(`Total: ${money(total)}`, 430, finalY + 28);
    doc.setFontSize(10);
    doc.text(`Importe con letra: ${totalEnLetras}`, 40, finalY + 50, {
      maxWidth: 520,
    });
    doc.text('Condiciones:', 40, finalY + 78);
    doc.text(doc.splitTextToSize(condiciones || '', 530), 40, finalY + 95);
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(company.notas || '', 530), 40, 730);
    doc.save(
      `${issuedFolio}-${(cliente || 'cliente').replace(/\s+/g, '-')}.pdf`
    );
    setFolio(getNextFolio(true));
  };

  const quickLoadDemo = () => {
    setCliente('Hotel Demo Cancún');
    setFecha(new Date().toISOString().slice(0, 10));
    setItems([
      {
        id: crypto.randomUUID(),
        flowerId: 'orquidea-phalaenopsis',
        producto: 'Orquídea Phalaenopsis',
        unidad: 'Tallo',
        cantidad: 10,
        precio: 120,
      },
      {
        id: crypto.randomUUID(),
        flowerId: 'ranunculo',
        producto: 'Ranúnculo',
        unidad: 'Manojo',
        cantidad: 6,
        precio: 350,
      },
      {
        id: crypto.randomUUID(),
        flowerId: 'hortensia',
        producto: 'Hortensia',
        unidad: 'Tallo',
        cantidad: 12,
        precio: 95,
      },
    ]);
  };

  return (
    <div style={styles.page}>
      <div style={styles.wrap}>
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <div style={styles.headerRow}>
              <div>
                <h1 style={styles.title}>Prefactura floral pro</h1>
                <div style={styles.subtitle}>
                  Cliente editable, folio automático, catálogo de flores y PDF
                  listo para WhatsApp.
                </div>
              </div>
              <div style={styles.buttonRow}>
                <button style={styles.btn} onClick={quickLoadDemo}>
                  Cargar demo
                </button>
                <button style={styles.btn} onClick={nuevaPrefactura}>
                  Nueva
                </button>
                <button style={styles.btnPrimary} onClick={exportPdf}>
                  Descargar PDF
                </button>
              </div>
            </div>
          </div>

          <div style={styles.cardBody}>
            <div style={styles.grid4}>
              <div style={styles.field}>
                <label style={styles.label}>Folio siguiente</label>
                <input style={styles.input} value={folio} readOnly />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Fecha</label>
                <input
                  style={styles.input}
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
              </div>
              <div style={{ ...styles.field, gridColumn: 'span 2' }}>
                <label style={styles.label}>Nombre del cliente</label>
                <input
                  style={styles.input}
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                  placeholder="Escribe el nombre del cliente"
                />
              </div>
            </div>

            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Variedad</th>
                    <th style={styles.th}>Producto editable</th>
                    <th style={styles.th}>Unidad</th>
                    <th style={styles.th}>Cantidad</th>
                    <th style={styles.th}>Precio</th>
                    <th style={styles.th}>Subtotal</th>
                    <th style={styles.th}></th>
                  </tr>
                </thead>
                <tbody>
                  {enrichedItems.map((item) => (
                    <tr key={item.id}>
                      <td style={styles.td}>
                        <select
                          style={styles.input}
                          value={item.flowerId}
                          onChange={(e) =>
                            onSelectFlower(item.id, e.target.value)
                          }
                        >
                          <option value="">Selecciona flor</option>
                          {flowers.map((flower) => (
                            <option key={flower.id} value={flower.id}>
                              {flower.nombre}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={item.producto}
                          onChange={(e) =>
                            updateRow(item.id, { producto: e.target.value })
                          }
                        />
                      </td>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={item.unidad}
                          onChange={(e) =>
                            updateRow(item.id, { unidad: e.target.value })
                          }
                        />
                      </td>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          value={item.cantidad}
                          onChange={(e) =>
                            updateRow(item.id, {
                              cantidad:
                                e.target.value === ''
                                  ? ''
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </td>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          type="text"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={item.precio}
                          onChange={(e) =>
                            updateRow(item.id, {
                              precio:
                                e.target.value === ''
                                  ? ''
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </td>
                      <td style={{ ...styles.td, fontWeight: 700 }}>
                        {money(item.subtotal)}
                      </td>
                      <td style={styles.td}>
                        <button
                          style={styles.btn}
                          onClick={() => removeRow(item.id)}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '16px',
                marginTop: '20px',
                flexWrap: 'wrap',
              }}
            >
              <button style={styles.btn} onClick={addRow}>
                Agregar renglón
              </button>
              <div style={styles.totalBox}>
                <div
                  style={{
                    fontSize: '12px',
                    letterSpacing: '0.2em',
                    color: '#aaa',
                    textTransform: 'uppercase',
                  }}
                >
                  Total
                </div>
                <div
                  style={{
                    fontSize: '32px',
                    fontWeight: 700,
                    marginTop: '8px',
                  }}
                >
                  {money(total)}
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    lineHeight: 1.5,
                    color: '#ddd',
                    marginTop: '10px',
                  }}
                >
                  {totalEnLetras}
                </div>
              </div>
            </div>

            <div style={{ ...styles.field, marginTop: '24px' }}>
              <label style={styles.label}>Condiciones / observaciones</label>
              <textarea
                style={{
                  ...styles.input,
                  minHeight: '100px',
                  resize: 'vertical',
                }}
                value={condiciones}
                onChange={(e) => setCondiciones(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <h2 style={{ margin: 0, fontSize: '24px' }}>
                Datos de tu distribuidora
              </h2>
            </div>
            <div style={styles.cardBody}>
              <div style={styles.field}>
                <label style={styles.label}>Nombre comercial</label>
                <input
                  style={styles.input}
                  value={company.nombre}
                  onChange={(e) =>
                    setCompany({ ...company, nombre: e.target.value })
                  }
                />
              </div>
              <div style={{ height: 16 }} />
              <div style={styles.field}>
                <label style={styles.label}>Contacto</label>
                <input
                  style={styles.input}
                  value={company.contacto}
                  onChange={(e) =>
                    setCompany({ ...company, contacto: e.target.value })
                  }
                />
              </div>
              <div style={{ height: 16 }} />
              <div style={styles.field}>
                <label style={styles.label}>Dirección</label>
                <input
                  style={styles.input}
                  value={company.direccion}
                  onChange={(e) =>
                    setCompany({ ...company, direccion: e.target.value })
                  }
                />
              </div>
              <div style={{ height: 16 }} />
              <div style={styles.field}>
                <label style={styles.label}>Nota fija al pie</label>
                <textarea
                  style={{ ...styles.input, minHeight: '90px' }}
                  value={company.notas}
                  onChange={(e) =>
                    setCompany({ ...company, notas: e.target.value })
                  }
                />
              </div>
              <div style={{ height: 16 }} />
              <div style={styles.field}>
                <label style={styles.label}>Logo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                />
                <div style={styles.tiny}>Se guarda en este navegador</div>
                {company.logo ? (
                  <img
                    src={company.logo}
                    alt="Logo"
                    style={{
                      height: 64,
                      objectFit: 'contain',
                      border: '1px solid #ddd',
                      borderRadius: 12,
                      padding: 8,
                      marginTop: 10,
                    }}
                  />
                ) : null}
              </div>
            </div>
          </div>

          <div style={styles.card}>
            <div
              style={{
                ...styles.cardHeader,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '24px' }}>
                Catálogo de flores
              </h2>
              <span style={styles.badge}>Catálogo</span>
            </div>
            <div style={styles.cardBody}>
              <div style={styles.field}>
                <label style={styles.label}>Nombre de la flor</label>
                <input
                  style={styles.input}
                  value={newFlower.nombre}
                  onChange={(e) =>
                    setNewFlower({ ...newFlower, nombre: e.target.value })
                  }
                />
              </div>
              <div style={{ height: 16 }} />
              <div style={styles.field}>
                <label style={styles.label}>Unidad</label>
                <input
                  style={styles.input}
                  value={newFlower.unidad}
                  onChange={(e) =>
                    setNewFlower({ ...newFlower, unidad: e.target.value })
                  }
                />
              </div>
              <div style={{ height: 16 }} />
              <button style={styles.btnPrimary} onClick={addFlowerToCatalog}>
                Guardar en catálogo
              </button>
              <div style={{ height: 20 }} />
              <div
                style={{
                  maxHeight: 320,
                  overflow: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {flowers.map((flower) => (
                  <div
                    key={flower.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      border: '1px solid #eee',
                      borderRadius: 16,
                      padding: '12px 14px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{flower.nombre}</div>
                      <div style={{ fontSize: 14, color: '#666' }}>
                        {flower.unidad}
                      </div>
                    </div>
                    <span style={styles.badge}>Catálogo</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 1100px) {
          .responsive-wrap { grid-template-columns: 1fr; }
        }
        @media (max-width: 1100px) {
          div[style*="grid-template-columns: 2fr 1fr"] { grid-template-columns: 1fr !important; }
        }
        @media (max-width: 900px) {
          div[style*="repeat(4, minmax(0, 1fr))"] { grid-template-columns: 1fr 1fr !important; }
        }
        @media (max-width: 640px) {
          div[style*="repeat(4, minmax(0, 1fr))"] { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
