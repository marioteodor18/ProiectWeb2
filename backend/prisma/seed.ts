import bcrypt from 'bcryptjs';
import { LedgerEventType, LocationCode, PrismaClient, Role } from '@prisma/client';
import { addCalendarMonths } from '../src/modules/loyalty/rules.js';

const prisma = new PrismaClient();

async function main() {
  const poiana = await prisma.location.upsert({
    where: { code: LocationCode.POIANA_AVRIGULUI },
    update: {},
    create: {
      code: LocationCode.POIANA_AVRIGULUI,
      name: 'Pensiunea Poiana Avrigului',
      description: '11 camere (duble, triple, apartamente și suite) și restaurant propriu',
    },
  });

  const green = await prisma.location.upsert({
    where: { code: LocationCode.GREEN_GARDEN },
    update: {},
    create: {
      code: LocationCode.GREEN_GARDEN,
      name: 'Green Garden Avrig',
      description: '5 camere duble și triple, acces la restaurantul Poiana Avrigului',
    },
  });

  const rewards = [
    {
      code: 'RED-NOTA-10',
      title: '10% Reducere nota restaurant',
      description: 'Reducere de 10% la restaurantul Poiana Avrigului la orice masă servită.',
      pointsCost: 300,
      discountAmount: null,
    },
    {
      code: 'MIC-DEJUN',
      title: '1 Mic dejun gratuit din partea casei',
      description: 'Mic dejun bufet suedez inclus din partea pensiunii (pentru 1 persoană).',
      pointsCost: 400,
      discountAmount: null,
    },
    {
      code: 'DESERT-2P',
      title: 'Desert gratuit (2 pers.)',
      description: 'Desert din partea casei pentru 2 persoane la restaurantul Poiana Avrigului.',
      pointsCost: 500,
      discountAmount: null,
    },
    {
      code: 'RED-100',
      title: 'Reducere 100 lei cazare',
      description: 'Reducere de 100 lei aplicată la cazare în oricare dintre cele două locații.',
      pointsCost: 1000,
      discountAmount: 100,
    },
    {
      code: 'RED-250',
      title: 'Reducere 250 lei cazare',
      description: 'Reducere de 250 lei aplicată la cazare în oricare dintre cele două locații.',
      pointsCost: 2500,
      discountAmount: 250,
    },
    {
      code: 'NOAPTE-CADOU',
      title: '1 Noapte gratuită din partea pensiunii',
      description: 'O noapte de cazare gratuită (cameră dublă) la alegere în extrasezon.',
      pointsCost: 3500,
      discountAmount: null,
    },
    {
      code: 'RED-500',
      title: 'Reducere 500 lei cazare',
      description: 'Reducere de 500 lei aplicată la cazare în oricare dintre cele două locații.',
      pointsCost: 5000,
      discountAmount: 500,
    },
  ];

  for (const r of rewards) {
    await prisma.reward.upsert({
      where: { code: r.code },
      update: { title: r.title, description: r.description, pointsCost: r.pointsCost, discountAmount: r.discountAmount },
      create: r,
    });
  }

  const holidays = [
    { date: '2026-04-12', name: 'Paște Ortodox 2026 (Ziua 1)' },
    { date: '2026-04-13', name: 'Paște Ortodox 2026 (Ziua 2)' },
    { date: '2026-12-25', name: 'Crăciun 2026 (Ziua 1)' },
    { date: '2026-12-26', name: 'Crăciun 2026 (Ziua 2)' },
    { date: '2026-12-31', name: 'Revelion 2026' },
    { date: '2027-01-01', name: 'Anul Nou 2027 (Ziua 1)' },
    { date: '2027-01-02', name: 'Anul Nou 2027 (Ziua 2)' },
    { date: '2027-05-02', name: 'Paște Ortodox 2027 (Ziua 1)' },
    { date: '2027-05-03', name: 'Paște Ortodox 2027 (Ziua 2)' },
    { date: '2027-12-25', name: 'Crăciun 2027 (Ziua 1)' },
    { date: '2027-12-26', name: 'Crăciun 2027 (Ziua 2)' },
  ];

  for (const h of holidays) {
    await prisma.holidayDate.upsert({
      where: { date: new Date(`${h.date}T00:00:00Z`) },
      update: { name: h.name },
      create: { date: new Date(`${h.date}T00:00:00Z`), name: h.name },
    });
  }

  const passwordHash = await bcrypt.hash('parola123', 10);
  const now = new Date();

  const usersToSeed = [
    {
      email: 'proprietar@poianaavrigului.ro',
      phone: '0740000001',
      name: 'Proprietar Poiana & Green Garden',
      role: Role.OWNER,
      locationId: null,
      qrToken: 'PW2-O-OWNER01',
    },
    {
      email: 'manager.poiana@poianaavrigului.ro',
      phone: '0740000002',
      name: 'Manager Poiana Avrigului',
      role: Role.MANAGER,
      locationId: poiana.id,
      qrToken: 'PW2-M-POIANA1',
    },
    {
      email: 'manager.greengarden@poianaavrigului.ro',
      phone: '0740000003',
      name: 'Manager Green Garden',
      role: Role.MANAGER,
      locationId: green.id,
      qrToken: 'PW2-M-GREEN01',
    },
    {
      email: 'receptie.poiana@poianaavrigului.ro',
      phone: '0740000004',
      name: 'Recepție Poiana Avrigului',
      role: Role.STAFF,
      locationId: poiana.id,
      qrToken: 'PW2-S-POIANA1',
    },
    {
      email: 'receptie.greengarden@poianaavrigului.ro',
      phone: '0740000005',
      name: 'Recepție Green Garden',
      role: Role.STAFF,
      locationId: green.id,
      qrToken: 'PW2-S-GREEN01',
    },
  ];

  let ownerId = '';
  for (const u of usersToSeed) {
    const upserted = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        ...u,
        passwordHash,
        consentAccepted: true,
        consentAt: now,
      },
    });
    if (u.role === Role.OWNER) ownerId = upserted.id;
  }

  // Demo guest with initial points if not yet present
  const existingGuest = await prisma.user.findUnique({ where: { email: 'oaspete@exemplu.ro' } });
  if (!existingGuest) {
    const demoGuest = await prisma.user.create({
      data: {
        email: 'oaspete@exemplu.ro',
        phone: '0740123456',
        name: 'Elena Ionescu (Demo)',
        passwordHash,
        role: Role.GUEST,
        consentAccepted: true,
        consentAt: now,
        qrToken: 'PW2-G-DEMO001',
      },
    });

    const signupLot = await prisma.pointLot.create({
      data: {
        guestId: demoGuest.id,
        sourceType: LedgerEventType.SIGNUP_BONUS,
        originalPoints: 20,
        remainingPoints: 20,
        earnedAt: now,
        expiresAt: addCalendarMonths(now, 12),
      },
    });
    await prisma.loyaltyLedger.create({
      data: {
        guestId: demoGuest.id,
        lotId: signupLot.id,
        eventType: LedgerEventType.SIGNUP_BONUS,
        pointsDelta: 20,
        balanceAfter: 20,
        note: 'Bonus de bun venit la înscriere (+20 pct)',
      },
    });

    const sampleBonusLot = await prisma.pointLot.create({
      data: {
        guestId: demoGuest.id,
        sourceType: LedgerEventType.FIRST_VISIT_BONUS,
        originalPoints: 550,
        remainingPoints: 550,
        earnedAt: now,
        expiresAt: addCalendarMonths(now, 12),
      },
    });
    await prisma.loyaltyLedger.create({
      data: {
        guestId: demoGuest.id,
        locationId: poiana.id,
        lotId: sampleBonusLot.id,
        eventType: LedgerEventType.PURCHASE_EARN,
        pointsDelta: 550,
        balanceAfter: 570,
        note: 'Sejur demonstrativ Poiana Avrigului (nivel Gold activ)',
      },
    });
  }

  // Seed default off-season weekday 2x campaign if none exist
  const campaignCount = await prisma.campaign.count();
  if (campaignCount === 0 && ownerId) {
    await prisma.campaign.create({
      data: {
        name: 'Extrasezon în timpul săptămânii (Puncte Duble)',
        description: 'Puncte duble (2x) de luni până vineri în extrasezon, valabil la ambele locații.',
        multiplier: 2,
        startDate: new Date('2026-10-01T00:00:00Z'),
        endDate: new Date('2027-04-30T23:59:59Z'),
        weekdaysOnly: true,
        locationId: null,
        createdById: ownerId,
        isActive: true,
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
