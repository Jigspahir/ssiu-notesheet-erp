import { Injectable, Logger } from '@nestjs/common';

export type ProvisioningStepStatus =
  | 'created'
  | 'already_exists'
  | 'skipped'
  | 'failed';

export type OverallProvisioningStatus =
  | 'provisioned'
  | 'partial'
  | 'manual_required';

export interface CloudflareProvisioningStepResult {
  status: ProvisioningStepStatus;
  recordName: string;
  target: string;
  message: string;
}

export interface VercelProvisioningStepResult {
  status: ProvisioningStepStatus;
  domain: string;
  message: string;
}

export interface TenantDomainProvisioningResult {
  status: OverallProvisioningStatus;
  domain: string;
  cnameRecord: string;
  cnameTarget: string;
  summary: string;
  cloudflare: CloudflareProvisioningStepResult;
  vercel: VercelProvisioningStepResult;
}

const DEFAULT_ROOT_DOMAIN = 'erp.jaymurlidhargroup.co.in';
const DEFAULT_VERCEL_CNAME_TARGET = '64c414af53021f3f.vercel-dns-017.com';
const EXTERNAL_TIMEOUT_MS = 8000;

function readTrimmedEnv(key: string): string {
  const raw = process.env[key];
  return typeof raw === 'string' ? raw.trim().replace(/[\r\n]+/g, '') : '';
}

@Injectable()
export class TenantDomainProvisioningService {
  private readonly logger = new Logger(TenantDomainProvisioningService.name);

  async provisionTenantSubdomain(
    slug: string,
  ): Promise<TenantDomainProvisioningResult> {
    const normalizedSlug = slug.trim().toLowerCase();
    const rootDomain =
      readTrimmedEnv('SAAS_PORTAL_ROOT_DOMAIN').toLowerCase() ||
      DEFAULT_ROOT_DOMAIN;
    const cnameTarget =
      readTrimmedEnv('VERCEL_CNAME_TARGET') || DEFAULT_VERCEL_CNAME_TARGET;
    const fqdn = `${normalizedSlug}.${rootDomain}`;
    const cnameRecord = `${normalizedSlug}.erp`;

    const [cloudflare, vercel] = await Promise.all([
      this.provisionCloudflareDns(fqdn, cnameRecord, cnameTarget),
      this.provisionVercelDomain(fqdn),
    ]);

    const cfReady =
      cloudflare.status === 'created' || cloudflare.status === 'already_exists';
    const vercelReady =
      vercel.status === 'created' || vercel.status === 'already_exists';

    const status: OverallProvisioningStatus =
      cfReady && vercelReady
        ? 'provisioned'
        : cfReady || vercelReady
          ? 'partial'
          : 'manual_required';

    const summary =
      status === 'provisioned'
        ? `Subdomain ${fqdn} is configured in Cloudflare DNS (DNS only) and Vercel.`
        : status === 'partial'
          ? `Partial provisioning for ${fqdn}: Cloudflare=${cloudflare.status}, Vercel=${vercel.status}.`
          : `Manual DNS/Vercel setup required for ${fqdn} (CNAME ${cnameRecord} -> ${cnameTarget}).`;

    return {
      status,
      domain: fqdn,
      cnameRecord,
      cnameTarget,
      summary,
      cloudflare,
      vercel,
    };
  }

  private async provisionCloudflareDns(
    fqdn: string,
    cnameRecord: string,
    cnameTarget: string,
  ): Promise<CloudflareProvisioningStepResult> {
    const token = readTrimmedEnv('CLOUDFLARE_API_TOKEN');
    const zoneId = readTrimmedEnv('CLOUDFLARE_ZONE_ID');

    if (!token || !zoneId) {
      return {
        status: 'skipped',
        recordName: cnameRecord,
        target: cnameTarget,
        message: 'Cloudflare API credentials are not configured.',
      };
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    try {
      const checkRes = await fetch(
        `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/dns_records?type=CNAME&name=${encodeURIComponent(fqdn)}`,
        {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
        },
      );

      if (checkRes.ok) {
        const checkBody = (await checkRes.json()) as {
          success?: boolean;
          result?: Array<{ id?: string; content?: string }>;
        };
        if (
          checkBody.success &&
          Array.isArray(checkBody.result) &&
          checkBody.result.length > 0
        ) {
          return {
            status: 'already_exists',
            recordName: cnameRecord,
            target: checkBody.result[0]?.content ?? cnameTarget,
            message: `Cloudflare CNAME for ${fqdn} already exists.`,
          };
        }
      }

      const createRes = await fetch(
        `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/dns_records`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            type: 'CNAME',
            name: cnameRecord,
            content: cnameTarget,
            ttl: 1,
            proxied: false,
          }),
          signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
        },
      );

      const createBody = (await createRes.json().catch(() => ({}))) as {
        success?: boolean;
        errors?: Array<{ code?: number; message?: string }>;
      };

      if (createRes.ok && createBody.success) {
        return {
          status: 'created',
          recordName: cnameRecord,
          target: cnameTarget,
          message: `Created DNS-only CNAME ${cnameRecord} -> ${cnameTarget}.`,
        };
      }

      const alreadyExists = createBody.errors?.some(
        (err) =>
          err.code === 81053 ||
          (typeof err.message === 'string' &&
            /already exists/i.test(err.message)),
      );
      if (alreadyExists) {
        return {
          status: 'already_exists',
          recordName: cnameRecord,
          target: cnameTarget,
          message: `Cloudflare CNAME for ${fqdn} already exists.`,
        };
      }

      const errMsg =
        createBody.errors?.[0]?.message ||
        `Cloudflare API returned status ${createRes.status}`;
      this.logger.warn(
        `Cloudflare DNS provisioning failed for ${fqdn}: ${errMsg}`,
      );
      return {
        status: 'failed',
        recordName: cnameRecord,
        target: cnameTarget,
        message: errMsg,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Network error';
      this.logger.warn(
        `Cloudflare DNS provisioning error for ${fqdn}: ${errMsg}`,
      );
      return {
        status: 'failed',
        recordName: cnameRecord,
        target: cnameTarget,
        message: errMsg,
      };
    }
  }

  private async provisionVercelDomain(
    fqdn: string,
  ): Promise<VercelProvisioningStepResult> {
    const token = readTrimmedEnv('VERCEL_TOKEN');
    const projectId = readTrimmedEnv('VERCEL_PROJECT_ID');
    const teamId = readTrimmedEnv('VERCEL_TEAM_ID');

    if (!token || !projectId) {
      return {
        status: 'skipped',
        domain: fqdn,
        message: 'Vercel API credentials are not configured.',
      };
    }

    const teamQuery = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    try {
      const addRes = await fetch(
        `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/domains${teamQuery}`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: fqdn }),
          signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
        },
      );

      const addBody = (await addRes.json().catch(() => ({}))) as {
        name?: string;
        error?: { code?: string; message?: string };
      };

      if (addRes.ok) {
        return {
          status: 'created',
          domain: fqdn,
          message: `Added ${fqdn} to Vercel project.`,
        };
      }

      const errCode = addBody.error?.code ?? '';
      const errMsg =
        addBody.error?.message || `Vercel API returned status ${addRes.status}`;

      if (
        addRes.status === 409 ||
        errCode === 'domain_already_exists' ||
        errCode === 'domain_already_in_use' ||
        /already/i.test(errMsg)
      ) {
        // Check if this project already owns the domain
        const getRes = await fetch(
          `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(fqdn)}${teamQuery}`,
          {
            method: 'GET',
            headers,
            signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
          },
        );
        if (getRes.ok) {
          return {
            status: 'already_exists',
            domain: fqdn,
            message: `${fqdn} is already attached to this Vercel project.`,
          };
        }
      }

      this.logger.warn(
        `Vercel domain provisioning failed for ${fqdn}: ${errMsg}`,
      );
      return {
        status: 'failed',
        domain: fqdn,
        message: errMsg,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Network error';
      this.logger.warn(
        `Vercel domain provisioning error for ${fqdn}: ${errMsg}`,
      );
      return {
        status: 'failed',
        domain: fqdn,
        message: errMsg,
      };
    }
  }
}
