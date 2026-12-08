import bcrypt from 'bcryptjs';
import prisma from './prisma.js';
import { isSqlServerConnected } from './db.js';

export async function ensureDefaultSeed() {
  if (!isSqlServerConnected) return;
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return;
    }

    console.log('🌱 No users found in Microsoft SQL Server database. Auto-seeding initial data via Prisma...');

    // 1. Roles
    const roleData = [
      { name: 'System Administrator', code: 'SYS_ADMIN', permissions: ['*'], isSystem: true },
      { name: 'Asset Administrator', code: 'ASSET_ADMIN', permissions: ['ASSETS_VIEW', 'ASSETS_CREATE', 'ASSETS_EDIT', 'ASSETS_TRANSITION'] },
      { name: 'Finance Asset Controller', code: 'FINANCE', permissions: ['ASSETS_VIEW', 'FINANCE_VIEW', 'FINANCE_RUN'] },
      { name: 'IT Asset Manager', code: 'IT_MANAGER', permissions: ['ASSETS_VIEW', 'DISCOVERY_VIEW', 'DISCOVERY_MATCH'] },
      { name: 'Facilities Manager', code: 'FACILITIES', permissions: ['ASSETS_VIEW', 'MAPS_VIEW', 'MAPS_EDIT'] },
      { name: 'Store Receiving', code: 'RECEIVING', permissions: ['RECEIVING_VIEW', 'RECEIVING_CREATE'] },
      { name: 'Custodian', code: 'CUSTODIAN', permissions: ['MY_ASSETS_VIEW'] },
      { name: 'Maintenance Technician', code: 'TECHNICIAN', permissions: ['WORK_ORDERS_VIEW', 'WORK_ORDERS_EDIT'] },
      { name: 'Auditor', code: 'AUDITOR', permissions: ['ASSETS_VIEW', 'AUDIT_VIEW'] },
      { name: 'Management', code: 'MANAGEMENT', permissions: ['REPORTS_VIEW', 'DASHBOARD_VIEW'] }
    ];

    const roles = [];
    for (const r of roleData) {
      let createdRole = await prisma.role.findFirst({
        where: { code: r.code, companyId: null }
      });
      if (!createdRole) {
        createdRole = await prisma.role.create({ data: r });
      }
      roles.push(createdRole);
    }

    const passwordHash = await bcrypt.hash('Admin@123', 10);

    // 2. Company & Sites
    const company = await prisma.company.upsert({
      where: { code: 'CMP-GLOBAL' },
      update: {},
      create: {
        code: 'CMP-GLOBAL',
        name: 'Infotatwaa Enterprise Corp',
        currency: 'USD',
        taxId: 'TX-99887766'
      }
    });

    const siteA = await prisma.site.upsert({
      where: { companyId_code: { companyId: company.id, code: 'SITE-HQ' } },
      update: {},
      create: {
        companyId: company.id,
        code: 'SITE-HQ',
        name: 'Global HQ Campus',
        city: 'San Francisco',
        country: 'USA'
      }
    });

    const bldgA = await prisma.building.create({
      data: {
        siteId: siteA.id,
        code: 'BLDG-A',
        name: 'Executive Tower A'
      }
    });

    const floor1 = await prisma.floor.create({
      data: {
        buildingId: bldgA.id,
        code: 'FL-01',
        name: 'Floor 1 Lobby & Server Room',
        floorNumber: 1
      }
    });

    const roomServer = await prisma.room.create({
      data: {
        floorId: floor1.id,
        code: 'RM-101',
        name: 'Data Center Server Room 101',
        roomType: 'DataCenter'
      }
    });

    // 3. User Accounts for 10 Enterprise Roles
    const usersToCreate = [
      { username: 'admin', email: 'admin@infotatwaa.com', fullName: 'System Administrator', roleCode: 'SYS_ADMIN' },
      { username: 'asset_admin', email: 'assetadmin@infotatwaa.com', fullName: 'Asset Administrator', roleCode: 'ASSET_ADMIN' },
      { username: 'finance', email: 'finance@infotatwaa.com', fullName: 'Finance Controller', roleCode: 'FINANCE' },
      { username: 'it_manager', email: 'itmanager@infotatwaa.com', fullName: 'IT Asset Manager', roleCode: 'IT_MANAGER' },
      { username: 'facilities', email: 'facilities@infotatwaa.com', fullName: 'Facilities Manager', roleCode: 'FACILITIES' },
      { username: 'receiving', email: 'receiving@infotatwaa.com', fullName: 'Store Receiving Lead', roleCode: 'RECEIVING' },
      { username: 'custodian', email: 'custodian@infotatwaa.com', fullName: 'Asset Custodian', roleCode: 'CUSTODIAN' },
      { username: 'technician', email: 'technician@infotatwaa.com', fullName: 'Maintenance Technician', roleCode: 'TECHNICIAN' },
      { username: 'auditor', email: 'auditor@infotatwaa.com', fullName: 'Compliance Auditor', roleCode: 'AUDITOR' },
      { username: 'management', email: 'management@infotatwaa.com', fullName: 'Executive Management', roleCode: 'MANAGEMENT' }
    ];

    let adminUser = null;
    for (const u of usersToCreate) {
      const role = roles.find(r => r.code === u.roleCode);
      const createdUser = await prisma.user.upsert({
        where: { username: u.username },
        update: {},
        create: {
          username: u.username,
          email: u.email,
          passwordHash,
          fullName: u.fullName,
          roleId: role.id,
          companyId: company.id,
          siteId: siteA.id,
          active: true
        }
      });
      if (u.roleCode === 'SYS_ADMIN') adminUser = createdUser;
    }

    const employee1 = await prisma.employee.upsert({
      where: { employeeCode: 'EMP-101' },
      update: {},
      create: {
        employeeCode: 'EMP-101',
        fullName: 'David Miller',
        email: 'david.m@infotatwaa.com',
        companyId: company.id
      }
    });

    // 4. Categories & Assets
    const catIT = await prisma.category.upsert({
      where: { code: 'CAT-IT' },
      update: {},
      create: {
        code: 'CAT-IT',
        name: 'IT Infrastructure & Compute',
        defaultUsefulLifeMonths: 36
      }
    });

    const mfrDell = await prisma.manufacturer.upsert({
      where: { name: 'Dell Technologies' },
      update: {},
      create: {
        name: 'Dell Technologies',
        website: 'https://dell.com'
      }
    });

    const modelDell = await prisma.assetModel.create({
      data: {
        modelNumber: 'LAT-5540',
        name: 'Dell Latitude 5540 i7 32GB',
        manufacturerId: mfrDell.id,
        categoryId: catIT.id
      }
    });

    const asset1 = await prisma.asset.upsert({
      where: { assetId: 'AST-2026-001' },
      update: {},
      create: {
        assetId: 'AST-2026-001',
        tagNumber: 'TAG-9001',
        barcode: 'TAG-9001',
        qrCode: 'QR-AST-2026-001',
        rfidEpc: 'E280116060009001',
        serialNumber: 'SN-DELL-9001',
        description: 'Dell PowerEdge R750 Rack Server',
        categoryId: catIT.id,
        manufacturerId: mfrDell.id,
        modelId: modelDell.id,
        lifecycleStatus: 'IN_SERVICE',
        condition: 'NEW',
        companyId: company.id,
        siteId: siteA.id,
        buildingId: bldgA.id,
        floorId: floor1.id,
        roomId: roomServer.id,
        custodianId: employee1.id,
        acquisitionValue: 8500.00,
        hostname: 'SRV-DB-PROD01',
        createdByUserId: adminUser.id
      }
    });

    await prisma.assetBookValue.upsert({
      where: { assetId_bookType: { assetId: asset1.id, bookType: 'CORPORATE' } },
      update: {},
      create: {
        assetId: asset1.id,
        bookType: 'CORPORATE',
        capitalizationDate: new Date(),
        capitalizationValue: asset1.acquisitionValue,
        usefulLifeMonths: 60,
        depreciationMethod: 'STRAIGHT_LINE',
        residualValue: 0,
        accumulatedDepreciation: 150.00,
        netBookValue: 8350.00
      }
    });

    console.log('✅ Auto-seeding completed successfully in Microsoft SQL Server 2025! Login with admin / Admin@123');
  } catch (err) {
    console.error('❌ Auto-seeding failed:', err.message);
  }
}
