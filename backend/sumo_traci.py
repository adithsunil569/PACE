"""Green-corridor controller for SUMO via TraCI (same logic as the browser engine).

Run: python sumo_traci.py chennai.sumocfg   (needs SUMO installed and SUMO_HOME set)
Ambulance vehicle id must be "AMB1" with vClass="emergency" in your routes file.
"""
import sys, traci

LEAD_SEC = 30
restore = {}  # tls_id -> original program id

def corridor_state(tls_id, link_index):
    """Green only for the ambulance's link; every other link red (no conflicting greens)."""
    n = len(traci.trafficlight.getRedYellowGreenState(tls_id))
    return "".join("G" if i == link_index else "r" for i in range(n))

def run(cfg):
    traci.start(["sumo-gui", "-c", cfg])
    while traci.simulation.getMinExpectedNumber() > 0:
        traci.simulationStep()
        if "AMB1" not in traci.vehicle.getIDList():
            continue
        speed = max(traci.vehicle.getSpeed("AMB1"), 5)
        upcoming = {t[0] for t in traci.vehicle.getNextTLS("AMB1")}
        for tls_id, link_idx, dist, _ in traci.vehicle.getNextTLS("AMB1"):
            if dist / speed <= LEAD_SEC and tls_id not in restore:
                restore[tls_id] = traci.trafficlight.getProgram(tls_id)
                traci.trafficlight.setRedYellowGreenState(tls_id, corridor_state(tls_id, link_idx))
        for tls_id in [t for t in restore if t not in upcoming]:  # passed -> restore
            traci.trafficlight.setProgram(tls_id, restore.pop(tls_id))
    traci.close()

if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else "chennai.sumocfg")
