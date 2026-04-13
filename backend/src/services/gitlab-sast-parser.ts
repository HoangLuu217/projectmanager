// Parse SAST report từ gl-sast-report.json file
import { AppDataSource } from '../config/database';
import { GitlabConfig } from '../models/gitlab-config.model';
import { Vulnerability, VulnerabilitySeverity, VulnerabilityScanner, VulnerabilityStatus } from '../models/vulnerability.model';

async function getConfig(projectId: number) {
	const config = await AppDataSource.getRepository(GitlabConfig).findOneBy({ project_id: projectId });
	if (!config) {
		throw new Error(`Không tìm thấy config GitLab cho project ${projectId}`);
	}
	return config;
}

function mapSeverity(gitlabSeverity: string): VulnerabilitySeverity {
  const map: Record<string, VulnerabilitySeverity> = {
    'critical': VulnerabilitySeverity.CRITICAL,
    'high': VulnerabilitySeverity.HIGH,
    'medium': VulnerabilitySeverity.MEDIUM,
    'low': VulnerabilitySeverity.LOW,
    'info': VulnerabilitySeverity.LOW,
  };
  return map[gitlabSeverity.toLowerCase()] || VulnerabilitySeverity.MEDIUM;
}

function mapScanner(scannerName: string): VulnerabilityScanner | null {
  if (!scannerName) return null;
  const name = scannerName.toLowerCase();
	if (name.includes('semgrep')) return VulnerabilityScanner.SAST;
  if (name.includes('sast')) return VulnerabilityScanner.SAST;
  if (name.includes('dependency')) return VulnerabilityScanner.DEPENDENCY;
  if (name.includes('container')) return VulnerabilityScanner.CONTAINER;
  if (name.includes('secret')) return VulnerabilityScanner.SECRET;
  return null;
}

function extractCve(value: string | null | undefined): string | null {
	if (!value) return null;
	const match = value.match(/CVE-\d{4}-\d{4,7}/i);
	return match ? match[0].toUpperCase() : null;
}

export async function syncVulnerabilitiesFromReport(projectId: number, reportContent: any): Promise<number> {
	const config = await getConfig(projectId);
	
	try {
		const report = typeof reportContent === 'string' ? JSON.parse(reportContent) : reportContent;
		const vulnerabilities = report.vulnerabilities || [];
		
		const repo = AppDataSource.getRepository(Vulnerability);
		let saved = 0;
		
		for (const item of vulnerabilities) {
			const fingerprint = `${item.location?.file}:${item.location?.start_line}:${item.id || 'unknown'}`;
			const severity = mapSeverity(item.severity || 'medium');
			const scanner = item.scanner?.name ? mapScanner(item.scanner.name) ?? VulnerabilityScanner.SAST : VulnerabilityScanner.SAST;
			const cve = extractCve(item.cve) || extractCve(item.message) || extractCve(item.description);
			const refUrl = item.identifiers && item.identifiers.length > 0 ? item.identifiers[0].url : null;
			
			const exists = await repo.findOne({
				where: { gitlab_config_id: config.id, fingerprint: fingerprint },
			});
			
			if (exists) {
				exists.title = item.title || item.message || 'SAST Finding';
				exists.description = item.description || `File: ${item.location?.file}, Lines: ${item.location?.start_line}-${item.location?.end_line}`;
				exists.severity = severity;
				exists.scanner = scanner;
				exists.cve = cve;
				exists.location_file = item.location?.file || null;
				exists.location_start_line = item.location?.start_line || null;
				exists.location_end_line = item.location?.end_line || null;
				exists.reference_url = refUrl;
				await repo.save(exists);
			} else {
				await repo.save({
					gitlab_config_id: config.id,
					fingerprint: fingerprint,
					external_finding_id: item.id,
					title: item.title || item.message || 'SAST Finding',
					description: item.description || `File: ${item.location?.file}, Lines: ${item.location?.start_line}-${item.location?.end_line}`,
					severity: severity,
					scanner: scanner,
					cve: cve,
					location_file: item.location?.file || null,
					location_start_line: item.location?.start_line || null,
					location_end_line: item.location?.end_line || null,
					reference_url: refUrl,
					status: VulnerabilityStatus.OPEN,
				});
				saved++;
			}
		}
		
		console.log(`Synced ${saved} new vulnerabilities from SAST report for project ${projectId}`);
		return saved;
	} catch (error: any) {
		console.error('Error syncing vulnerabilities from report:', error);
		throw new Error(`Lỗi parse SAST report: ${error.message}`);
	}
}
