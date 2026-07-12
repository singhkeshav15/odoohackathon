-- =================================================================================
-- RPC Functions for Atomic State Transitions
-- =================================================================================

-- 1. allocate_asset
CREATE OR REPLACE FUNCTION public.allocate_asset(
  p_asset_id uuid,
  p_employee_id uuid,
  p_department_id uuid,
  p_expected_return_date date
) RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_asset_status text;
  v_allocation_id uuid;
BEGIN
  -- 1. Check if asset is available using FOR UPDATE to lock the row
  SELECT status INTO v_asset_status FROM assets WHERE id = p_asset_id FOR UPDATE;
  
  IF v_asset_status != 'available' THEN
    RAISE EXCEPTION 'Asset is not available for allocation. Current status: %', v_asset_status;
  END IF;

  -- 2. Insert allocation
  INSERT INTO allocations (asset_id, employee_id, department_id, expected_return_date, status)
  VALUES (p_asset_id, p_employee_id, p_department_id, p_expected_return_date, 'active')
  RETURNING id INTO v_allocation_id;

  -- 3. Update asset status
  UPDATE assets SET status = 'allocated' WHERE id = p_asset_id;

  RETURN json_build_object('success', true, 'allocation_id', v_allocation_id);
END;
$$;

-- 2. approve_maintenance
CREATE OR REPLACE FUNCTION public.approve_maintenance(
  p_request_id uuid,
  p_approver_id uuid
) RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_asset_id uuid;
  v_req_status text;
BEGIN
  SELECT asset_id, status INTO v_asset_id, v_req_status FROM maintenance_requests WHERE id = p_request_id FOR UPDATE;
  
  IF v_req_status != 'pending' THEN
    RAISE EXCEPTION 'Request is not pending.';
  END IF;

  UPDATE maintenance_requests SET status = 'approved', approved_by = p_approver_id WHERE id = p_request_id;
  UPDATE assets SET status = 'under_maintenance' WHERE id = v_asset_id;

  RETURN json_build_object('success', true);
END;
$$;

-- 3. resolve_maintenance
CREATE OR REPLACE FUNCTION public.resolve_maintenance(
  p_request_id uuid
) RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_asset_id uuid;
  v_req_status text;
BEGIN
  SELECT asset_id, status INTO v_asset_id, v_req_status FROM maintenance_requests WHERE id = p_request_id FOR UPDATE;
  
  IF v_req_status != 'approved' THEN
    RAISE EXCEPTION 'Request is not approved.';
  END IF;

  UPDATE maintenance_requests SET status = 'resolved', resolved_at = now() WHERE id = p_request_id;
  UPDATE assets SET status = 'available' WHERE id = v_asset_id;

  RETURN json_build_object('success', true);
END;
$$;

-- 4. create_booking
CREATE OR REPLACE FUNCTION public.create_booking(
  p_resource_asset_id uuid,
  p_employee_id uuid,
  p_start_time timestamptz,
  p_end_time timestamptz
) RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_conflict_count int;
  v_booking_id uuid;
BEGIN
  -- Check for overlapping active bookings (status != 'cancelled')
  SELECT COUNT(*) INTO v_conflict_count
  FROM bookings
  WHERE resource_asset_id = p_resource_asset_id
    AND status IN ('upcoming', 'ongoing')
    AND (
      (p_start_time < end_time AND p_end_time > start_time)
    );

  IF v_conflict_count > 0 THEN
    RAISE EXCEPTION 'Resource is already booked for this time slot.';
  END IF;

  INSERT INTO bookings (resource_asset_id, booked_by_employee_id, start_time, end_time, status)
  VALUES (p_resource_asset_id, p_employee_id, p_start_time, p_end_time, 'upcoming')
  RETURNING id INTO v_booking_id;

  RETURN json_build_object('success', true, 'booking_id', v_booking_id);
END;
$$;
