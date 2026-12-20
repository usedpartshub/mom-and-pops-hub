import os
import subprocess
import threading
import time
import json

class NexusHarvester:
    """
    The Harvester: Automatically clones GitHub repositories and wgets targeted URLs
    directly to the SD Vault path.
    """
    def __init__(self, vault_path="/storage/0000-0000/NexusVault/"):
        self.vault_path = vault_path
        self.repos_path = os.path.join(self.vault_path, "repos")
        self.web_clones_path = os.path.join(self.vault_path, "web_clones")
        
        for path in [self.repos_path, self.web_clones_path]:
            if not os.path.exists(path):
                os.makedirs(path)

    def clone_repo(self, repo_url):
        repo_name = repo_url.split("/")[-1].replace(".git", "")
        target_path = os.path.join(self.repos_path, repo_name)
        if os.path.exists(target_path):
            print(f"[NEXUS] Repo {repo_name} already exists in Vault. Skipping.")
            return
        print(f"[NEXUS] Harvesting repo: {repo_url}")
        subprocess.run(["git", "clone", repo_url, target_path])

    def harvest_url(self, url):
        print(f"[NEXUS] Harvesting URL: {url}")
        # wget flags: mirror, page-requisites, adjust-extension, convert-links, backup-converted, no-parent
        subprocess.run(["wget", "-m", "-p", "-E", "-k", "-K", "-np", url, "-P", self.web_clones_path])

class NexusSensorWatchdog:
    """
    Sensor Watchdog: Monitors magnetometer and RF levels. 
    Triggers SMTP Tunnel alert on spikes.
    """
    def __init__(self, smtp_tunnel_callback):
        self.smtp_tunnel_callback = smtp_tunnel_callback
        self.running = False
        self.threshold_mag = 120.0  # uT
        self.threshold_rf = -40.0   # dBm
        self.monitor_thread = None

    def start(self):
        print("[NEXUS] Sensor Watchdog Engaged.")
        self.running = True
        self.monitor_thread = threading.Thread(target=self._monitor_loop, daemon=True)
        self.monitor_thread.start()

    def stop(self):
        self.running = False
        if self.monitor_thread:
            self.monitor_thread.join()

    def _monitor_loop(self):
        while self.running:
            mag = self._get_mag_reading()
            rf = self._get_rf_reading()
            
            if mag > self.threshold_mag or rf > self.threshold_rf:
                alert_msg = f"CRITICAL: Physical/RF Tamper Detected! MAG: {mag}uT, RF: {rf}dBm"
                print(f"[NEXUS] {alert_msg}")
                self.smtp_tunnel_callback(alert_msg)
            
            time.sleep(2)

    def _get_mag_reading(self):
        # In a real Termux environment, this would call 'termux-sensor'
        return 45.0 # Mock baseline

    def _get_rf_reading(self):
        # Mock RF baseline
        return -75.0

class NexusVMMacroBridge:
    """
    VM Macro Bridge: Sends shell commands from Termux to Windows VM via SSH/ADB.
    """
    def __init__(self, vm_ip="192.168.1.100", ssh_user="nexus_admin"):
        self.vm_ip = vm_ip
        self.ssh_user = ssh_user

    def trigger_macro(self, macro_name, params=None):
        print(f"[NEXUS] Triggering VM Macro: {macro_name}")
        command = f"powershell.exe -ExecutionPolicy Bypass -File C:\\Nexus\\Macros\\{macro_name}.ps1"
        if params:
            command += f" -Params '{json.dumps(params)}'"
        
        # Bridge via SSH
        ssh_cmd = f"ssh {self.ssh_user}@{self.vm_ip} \"{command}\""
        subprocess.run(ssh_cmd, shell=True)

# Integration Example
if __name__ == "__main__":
    def mock_smtp_alert(msg):
        print(f"SMTP TUNNEL -> SENDING ENCRYPTED ALERT: {msg}")

    harvester = NexusHarvester()
    watchdog = NexusSensorWatchdog(mock_smtp_alert)
    bridge = NexusVMMacroBridge()

    watchdog.start()
    # harvester.clone_repo("https://github.com/example/repair-manuals")
    # bridge.trigger_macro("build_silo", {"niche": "mechanical"})
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        watchdog.stop()
