# TODO(verify against original V8 sections 17-22)
def profile_cost(net,validation,bank,stats,marks):
    # End-to-end neural timings include input packing and transfer. Geometry is timed separately.
    process=psutil.Process()
    before=process.memory_info().rss
    imgs=[c for c in validation if c['review']!='generated' and c['usable']]
    sample=[next(c for c in imgs if c['t']==y) for y in range(59)]
    accelerator=next(net.parameters()).device
    def sync():
        if accelerator.type=='cuda':torch.cuda.synchronize(accelerator)
    def timing(n):
        images=[r['ink'] for r in sample[:n]]
        for _ in range(2):forward_inks(net,images)
        times=[]
        for _ in range(3 if SMOKE else 20):
            sync()
            t=time.perf_counter()
            forward_inks(net,images)
            sync()
            times.append((time.perf_counter()-t)*1000)
        return dict(batch_size=n,repeats=len(times),median_ms=np.median(times),
                    p95_ms=np.percentile(times,95),ms_per_image=np.median(times)/n)
    single,batch=timing(1),timing(32)
    costs=[];elapsed=[]
    for r in sample:
        a=v8_shape(r['ink'])
        for _,ref in bank[r['t']]:
            t=time.perf_counter()
            _,ms=region_scores(a,ref)
            elapsed.append((time.perf_counter()-t)*1000)
            costs.append(ms)
    names=['foreground_ssim','local_map_tiles','body_modifier','second_scale','chamfer_centerline','distance_decay']
    return dict(host=platform.platform(),device=str(accelerator),phone_measured=False,
        rss_before_bytes=before,rss_after_bytes=process.memory_info().rss,
        single=single,batch=batch,reference_pairs=len(costs),pair_median_ms=np.median(elapsed),
        components_median_ms=dict(zip(names,np.median(costs,axis=0))),
        components_p95_ms=dict(zip(names,np.percentile(costs,95,axis=0))))
cost_report=profile_cost(model,val_controls,bank,stats,marks)
dump(REPORT/'latency.json',cost_report)
print(cost_report)
