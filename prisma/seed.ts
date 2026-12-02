/* oneSEVEN Billing demo data: run with `npm run db:seed`. Login: demo@oneseven.local / demo12345 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { calcDoc, financialYear } from "../src/lib/gst";

const db = new PrismaClient();

async function main() {
  const email = "demo@oneseven.local";
  const existing = await db.user.findUnique({ where: { email } });
  if (existing && process.env.SEED_IF_MISSING === "1") {
    console.log("Demo data already present, skipping.");
    return;
  }
  if (existing) {
    const m = await db.membership.findFirst({ where: { userId: existing.id } });
    if (m) await db.organization.delete({ where: { id: m.organizationId } });
    await db.user.delete({ where: { id: existing.id } });
    await db.user.deleteMany({ where: { email: { in: ["priya@oneseven.local", "rahul@oneseven.local"] } } });
  }
  const hash = await bcrypt.hash("demo12345", 12);
  const org = await db.organization.create({ data: { name: "Demo Finserv (Pune)", city: "Pune" } });

  const owner = await db.user.create({ data: { name: "Anand Kulkarni", email, passwordHash: hash } });
  const priya = await db.user.create({ data: { name: "Priya Deshmukh", email: "priya@oneseven.local", passwordHash: hash } });
  const rahul = await db.user.create({ data: { name: "Rahul Patil", email: "rahul@oneseven.local", passwordHash: hash } });
  await db.membership.createMany({
    data: [
      { userId: owner.id, organizationId: org.id, role: "OWNER" },
      { userId: priya.id, organizationId: org.id, role: "MANAGER" },
      { userId: rahul.id, organizationId: org.id, role: "AGENT" },
    ],
  });

  await seedBilling(org.id, owner.id);
  console.log("Seeded demo organisation. Sign in as demo@oneseven.local / demo12345");
}

/** Billing & Payments demo: business details, customers, items, quotes, invoices and payments. */
async function seedBilling(orgId: string, userId: string) {
  await db.subscription.createMany({ data: [
    { organizationId: orgId, appKey: "billing", status: "ACTIVE", plan: "PROFESSIONAL" },
  ] });
  await db.billingProfile.create({ data: {
    organizationId: orgId, legalName: "Demo Finserv Private Limited", gstin: "27AAPFU0939F1ZV", stateCode: "27",
    address: "2nd Floor, Karve Road", city: "Pune", pincode: "411038", email: "accounts@demofinserv.example", phone: "+91 20 4000 1234",
    upiId: "demofinserv@okhdfcbank", bankName: "HDFC Bank", bankAccount: "50200012345678", bankIfsc: "HDFC0000123",
    terms: "Payment due within 15 days of the invoice date. Please quote the invoice number with your payment.",
  } });
  const cust = await Promise.all([
    db.customer.create({ data: { organizationId: orgId, name: "Sahyadri Traders", gstin: "27AAACS1234A1Z1", stateCode: "27", email: "accounts@sahyadri.example", phone: "9822011111", address: "Shop 4, Laxmi Road", city: "Pune" } }),
    db.customer.create({ data: { organizationId: orgId, name: "Deccan Foods LLP", stateCode: "29", email: "finance@deccanfoods.example", address: "Peenya Industrial Area", city: "Bengaluru" } }),
    db.customer.create({ data: { organizationId: orgId, name: "Kulkarni & Sons", stateCode: "27", email: "kulkarni.sons@example.com", city: "Nashik" } }),
    db.customer.create({ data: { organizationId: orgId, name: "Gujarat Polymers Ltd", stateCode: "24", email: "ap@gujpoly.example", city: "Ahmedabad" } }),
  ]);
  const items = [
    { name: "Loan processing consultancy", hsnSac: "997159", unit: "Nos", rate: 15000, gstRate: 18 },
    { name: "Project report preparation", hsnSac: "998311", unit: "Nos", rate: 25000, gstRate: 18 },
    { name: "Document verification", hsnSac: "998399", unit: "Case", rate: 1500, gstRate: 18 },
    { name: "Annual advisory retainer", hsnSac: "997159", unit: "Year", rate: 60000, gstRate: 18 },
  ];
  await db.item.createMany({ data: items.map((i) => ({ ...i, organizationId: orgId })) });
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const day = (n: number) => new Date(today.getTime() + n * 864e5);
  let invNo = 0, qtNo = 0;
  const make = async (type: "INVOICE" | "QUOTE", c: (typeof cust)[number], lines: { i: number; qty: number }[], issued: number, dueIn: number, status: "DRAFT" | "ISSUED" | "ACCEPTED", paid = 0) => {
    const inter = (c.stateCode ?? "27") !== "27";
    const ls = lines.map(({ i, qty }) => ({ ...items[i], qty, discountPct: 0 }));
    const t = calcDoc(ls, inter);
    const issueDate = day(issued);
    const number = status === "DRAFT" ? null : type === "INVOICE" ? `INV/${financialYear(issueDate)}/${String(++invNo).padStart(4, "0")}` : `QT/${financialYear(issueDate)}/${String(++qtNo).padStart(4, "0")}`;
    const totalRs = t.total / 100;
    const st = type === "INVOICE" && status === "ISSUED" ? (paid >= totalRs ? "PAID" : paid > 0 ? "PARTIAL" : "ISSUED") : status;
    const doc = await db.billDoc.create({ data: {
      organizationId: orgId, type, number, status: st, customerId: c.id, issueDate, dueDate: day(issued + dueIn),
      placeOfSupply: c.stateCode ?? "27", interState: inter, subtotal: t.subtotal / 100, cgst: t.cgst / 100, sgst: t.sgst / 100, igst: t.igst / 100,
      roundOff: t.roundOff / 100, total: totalRs, amountPaid: paid, createdById: userId,
      payToken: type === "INVOICE" && status !== "DRAFT" ? `demo-${type}-${number?.replace(/\W/g, "")}` : null,
      lines: { create: ls.map((l, k) => ({ position: k, description: l.name, hsnSac: l.hsnSac, qty: l.qty, unit: l.unit, rate: l.rate, gstRate: l.gstRate,
        taxable: t.lines[k].taxable / 100, tax: t.lines[k].tax / 100, amount: t.lines[k].amount / 100 })) },
    } });
    if (paid > 0) await db.payment.create({ data: { organizationId: orgId, docId: doc.id, amount: paid, method: "UPI", reference: `4123${String(doc.id).slice(-8).toUpperCase()}`, paidOn: day(issued + 3), recordedById: userId } });
    return doc;
  };
  await make("INVOICE", cust[0], [{ i: 0, qty: 1 }, { i: 2, qty: 4 }], -40, 15, "ISSUED", 0);        // overdue
  const paidInv = await make("INVOICE", cust[1], [{ i: 1, qty: 1 }], -20, 15, "ISSUED", 0);
  await make("INVOICE", cust[2], [{ i: 3, qty: 1 }], -10, 15, "ISSUED", 30000);                        // part paid
  await make("INVOICE", cust[3], [{ i: 0, qty: 2 }], -6, 15, "ISSUED", 35400);                         // paid (IGST)
  await make("INVOICE", cust[0], [{ i: 2, qty: 10 }], -2, 15, "ISSUED", 0);
  await make("QUOTE", cust[3], [{ i: 3, qty: 1 }, { i: 1, qty: 1 }], -3, 30, "ISSUED");
  await make("QUOTE", cust[1], [{ i: 0, qty: 3 }], -1, 30, "ACCEPTED");
  await make("INVOICE", cust[2], [{ i: 2, qty: 2 }], 0, 15, "DRAFT");
  await db.counter.createMany({ data: [
    { organizationId: orgId, series: `INVOICE:${financialYear(today)}`, next: invNo + 1 },
    { organizationId: orgId, series: `QUOTE:${financialYear(today)}`, next: qtNo + 1 },
  ] });
  // A payment the customer reported through the payment page, waiting for confirmation.
  await db.payment.create({ data: { organizationId: orgId, docId: paidInv.id, amount: Number(paidInv.total), method: "UPI", reference: "412987654321", paidOn: day(-1), status: "PENDING", submittedByCustomer: true, payerName: "Deccan Foods LLP" } });
}

main().finally(() => db.$disconnect());
