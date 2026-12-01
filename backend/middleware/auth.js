import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import prisma from '../config/prisma.js';
import { isSqlServerConnected } from '../config/db.js';
import { getEffectiveDataRightsForUser, buildDataScopeWhereClause } from '../modules/admin/dataRights.service.js';
import { getStoredRolePermissions } from '../modules/admin/adminOrg.controller.js';

export async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    let token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication token required' });
    }

    let decoded;
    if (token.startsWith('demo-')) {
      if (config.env === 'production') {
        return res.status(401).json({ success: false, message: 'Demo tokens are not permitted in production environment' });
      }
      decoded = {
        id: 'usr-admin-01',
        username: 'admin',
        fullName: 'John Doe',
        role: { code: 'SYS_ADMIN', name: 'System Administrator' },
        companyId: null
      };
    } else {
      decoded = jwt.verify(token, config.jwt.secret);
    }
    let user = null;
    if (isSqlServerConnected) {
      try {
        user = await prisma.user.findFirst({
          where: {
            OR: [
              { id: decoded.id },
              { username: decoded.username }
            ]
          },
          include: {
            role: true,
            dataScopes: true,
            company: true
          }
        });
      } catch (e) {
        // Fallback
      }
    }

    if (!user) {
      user = {
        id: decoded.id || 'usr-admin-01',
        username: decoded.username || 'admin',
        fullName: decoded.fullName || 'System Administrator',
        role: decoded.role || { code: 'SYS_ADMIN', name: 'System Administrator' },
        companyId: decoded.companyId || null,
        active: true
      };
    } else {
      if (!user.companyId && decoded.companyId) {
        user.companyId = decoded.companyId;
      }
    }

    if (!user.active) {
      return res.status(401).json({ success: false, message: 'User account is inactive' });
    }

    if (user.role) {
      let rp = user.role.permissions;
      if (typeof rp === 'string') {
        try { rp = JSON.parse(rp); } catch (_) { rp = {}; }
      }
      const isEmptyRp = !rp || (typeof rp === 'object' && !Array.isArray(rp) && Object.keys(rp).length === 0) || (Array.isArray(rp) && rp.length === 0);
      if (isEmptyRp) {
        const stored = getStoredRolePermissions(user.role.id, user.role.code);
        if (stored) user.role = { ...user.role, permissions: stored };
      }
    }

    req.user = user;
    // Multi-Tenant Isolation & Data Rights Scoping
    const companyId = user.companyId || (user.company && user.company.id) || null;
    req.tenantCompanyId = companyId;
    req.tenantFilter = companyId ? { companyId } : {};

    try {
      const rights = await getEffectiveDataRightsForUser(user);
      req.userDataRights = rights;
      req.dataScopeFilter = buildDataScopeWhereClause(rights, companyId);
    } catch (_) {
      req.userDataRights = { allAccess: true };
      req.dataScopeFilter = companyId ? { companyId } : {};
    }

    next();
  } catch (err) {
    return res.status(403).json({ success: false, message: 'Invalid or expired token', error: err.message });
  }
}
