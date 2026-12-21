#!/usr/bin/env bash
# Initialising contracts is now done by the "Testnet Deploy" workflow in Remitpulse/contracts.
# Admins are set at deployment, so there is no separate init step.
echo "Use https://github.com/Remitpulse/contracts/actions/workflows/testnet-deploy.yml" >&2
exit 1
